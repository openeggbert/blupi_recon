#include "net_enet/web_socket.h"

#include "net_enet/tls.h"

#include <enet/enet.h>

#include <algorithm>
#include <array>
#include <bit>
#include <cctype>
#include <charconv>
#include <chrono>
#include <deque>
#include <format>
#include <random>
#include <string_view>

namespace blupi {
namespace {

using Clock = std::chrono::steady_clock;

constexpr std::size_t kLongest = 65536;
constexpr std::chrono::seconds kPatience{ 8 };

std::string lower(std::string s)
{
	std::ranges::transform(s, s.begin(), [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
	return s;
}

// SHA-1, only for the server's proof that it understood the request.
std::array<std::uint8_t, 20> sha1(std::string_view text)
{
	std::array<std::uint32_t, 5> h{ 0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0 };
	Bytes m(text.begin(), text.end());
	const std::uint64_t bits = m.size() * 8;
	m.push_back(0x80);
	while (m.size() % 64 != 56) m.push_back(0);
	for (int i = 7; i >= 0; --i) m.push_back(static_cast<std::uint8_t>(bits >> (8 * i)));
	for (std::size_t block = 0; block < m.size(); block += 64) {
		std::array<std::uint32_t, 80> w{};
		for (std::size_t i = 0; i < 64; ++i) w[i / 4] = w[i / 4] << 8 | m[block + i];
		for (std::size_t i = 16; i < 80; ++i) w[i] = std::rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
		auto [a, b, c, d, e] = h;
		for (std::size_t i = 0; i < 80; ++i) {
			const std::uint32_t f = i < 20 ? (b & c) | (~b & d) : i < 40 || i >= 60 ? b ^ c ^ d : (b & c) | (b & d) | (c & d);
			constexpr std::array<std::uint32_t, 4> k{ 0x5A827999, 0x6ED9EBA1, 0x8F1BBCDC, 0xCA62C1D6 };
			const std::uint32_t t = std::rotl(a, 5) + f + e + k[i / 20] + w[i];
			e = d;
			d = c;
			c = std::rotl(b, 30);
			b = a;
			a = t;
		}
		h = { h[0] + a, h[1] + b, h[2] + c, h[3] + d, h[4] + e };
	}
	std::array<std::uint8_t, 20> digest{};
	for (std::size_t i = 0; i < 20; ++i) digest[i] = static_cast<std::uint8_t>(h[i / 4] >> (24 - 8 * (i % 4)));
	return digest;
}

template <std::size_t N> std::string base64(const std::array<std::uint8_t, N>& bytes)
{
	constexpr std::string_view letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	std::string out;
	for (std::size_t i = 0; i < N; i += 3) {
		std::uint32_t v = 0;
		for (std::size_t j = 0; j < 3; ++j) v = v << 8 | (i + j < N ? bytes[i + j] : 0U);
		for (std::size_t j = 0; j < 4; ++j) out += j <= N - i ? letters[v >> (18 - 6 * j) & 63] : '=';
	}
	return out;
}

std::uint8_t random_byte()
{
	thread_local std::mt19937 random{ std::random_device{}() };
	return static_cast<std::uint8_t>(random());
}

} // namespace

struct WebSocket::Wire final : Tls::Wire {
	enum class Step { Connecting, Securing, Asking, Talking };

	WebSocket::State state = WebSocket::State::Closed;
	Step step = Step::Connecting;
	Url url;
	ENetSocket socket = ENET_SOCKET_NULL;
	Tls tls;
	Bytes in, out, message;
	bool unfinished = false;                // The message goes on in the next frame.
	std::deque<Bytes> messages;
	std::string key, error;
	Clock::time_point deadline;

	~Wire() override { drop(); }

	void drop()
	{
		tls.stop();
		if (socket != ENET_SOCKET_NULL) enet_socket_destroy(socket);
		socket = ENET_SOCKET_NULL;
	}
	void fail(const std::string& why)
	{
		if (state == WebSocket::State::Connecting || state == WebSocket::State::Open) {
			state = WebSocket::State::Failed;
			error = why;
		}
		drop();
	}

	// The open way itself.
	int put(const std::uint8_t* data, std::size_t size) override
	{
		if (socket == ENET_SOCKET_NULL) return Tls::kBroken;
		ENetBuffer b;
		b.data = const_cast<std::uint8_t*>(data);       // ENet only reads it.
		b.dataLength = size;
		const int n = enet_socket_send(socket, nullptr, &b, 1);
		return n < 0 ? Tls::kBroken : n;
	}
	int take(std::uint8_t* data, std::size_t size) override
	{
		if (socket == ENET_SOCKET_NULL) return Tls::kBroken;
		ENetBuffer b;
		b.data = data;
		b.dataLength = size;
		int n = enet_socket_receive(socket, nullptr, &b, 1);
		if (n == 0) {
			// ENet says 0 both when nothing has come and when the other end has
			// closed; a closed one can always be read, and gives nothing again.
			enet_uint32 what = ENET_SOCKET_WAIT_RECEIVE;
			if (enet_socket_wait(socket, &what, 0) != 0 || !(what & ENET_SOCKET_WAIT_RECEIVE)) return 0;
			n = enet_socket_receive(socket, nullptr, &b, 1);
			if (n == 0) return Tls::kClosed;
		}
		return n < 0 ? Tls::kBroken : n;
	}

	void ask()
	{
		std::array<std::uint8_t, 16> nonce{};
		std::ranges::generate(nonce, random_byte);
		key = base64(nonce);
		const std::string request = std::format("GET {} HTTP/1.1\r\nHost: {}:{}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
			"Sec-WebSocket-Key: {}\r\nSec-WebSocket-Version: 13\r\nUser-Agent: blupi-modern\r\n\r\n", url.path, url.host, url.port, key);
		out.insert(out.end(), request.begin(), request.end());
		step = Step::Asking;
	}

	void frame(std::uint8_t kind, const Bytes& data)
	{
		out.push_back(0x80 | kind);
		const std::size_t size = data.size();
		if (size < 126) out.push_back(static_cast<std::uint8_t>(0x80 | size));
		else if (size < 65536) out.insert(out.end(), { 0x80 | 126, static_cast<std::uint8_t>(size >> 8), static_cast<std::uint8_t>(size) });
		else {
			out.push_back(0x80 | 127);
			for (int i = 7; i >= 0; --i) out.push_back(static_cast<std::uint8_t>(static_cast<std::uint64_t>(size) >> (8 * i)));
		}
		std::array<std::uint8_t, 4> mask{};
		std::ranges::generate(mask, random_byte);
		out.insert(out.end(), mask.begin(), mask.end());
		for (std::size_t i = 0; i < size; ++i) out.push_back(data[i] ^ mask[i % 4]);
	}

	void write()
	{
		while (!out.empty() && socket != ENET_SOCKET_NULL) {
			const int n = url.secure ? tls.write(out.data(), out.size()) : put(out.data(), out.size());
			if (n < 0) return fail(url.secure ? tls.error() : "the connection to the server broke");
			if (n == 0) return;
			out.erase(out.begin(), out.begin() + n);
		}
	}
	void read()
	{
		for (int round = 0; round < 64 && socket != ENET_SOCKET_NULL; ++round) {
			std::array<std::uint8_t, 4096> chunk{};
			const int n = url.secure ? tls.read(chunk.data(), chunk.size()) : take(chunk.data(), chunk.size());
			if (n == 0) return;
			if (n < 0) return fail(n == Tls::kClosed ? "the server closed the connection" : url.secure ? tls.error() : "the connection to the server broke");
			in.insert(in.end(), chunk.begin(), chunk.begin() + n);
			if (in.size() > 4 * kLongest) return fail("too much data from the server");
		}
	}

	// The server agrees to speak in messages.
	void hear_answer()
	{
		if (socket == ENET_SOCKET_NULL) return;
		constexpr std::string_view end = "\r\n\r\n";
		const auto at = std::ranges::search(in, end).begin();
		if (at == in.end()) {
			if (in.size() > 8192) fail("the server did not answer as a WebSocket server");
			return;
		}
		const std::string head(in.begin(), at);
		in.erase(in.begin(), at + static_cast<std::ptrdiff_t>(end.size()));
		const std::string small = lower(head);
		if (!small.starts_with("http/1.1 101")) return fail(std::format("the server did not accept the connection ({})", head.substr(0, head.find('\r'))));
		constexpr std::string_view field = "\r\nsec-websocket-accept:";
		const auto found = small.find(field);
		const auto value = found == std::string::npos ? found : head.find_first_not_of(" \t", found + field.size());
		if (value == std::string::npos || head.substr(value, head.find('\r', value) - value) != base64(sha1(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")))
			return fail("the server did not answer as a WebSocket server");
		step = Step::Talking;
		state = WebSocket::State::Open;
	}

	void hear_frames()
	{
		while (socket != ENET_SOCKET_NULL && in.size() >= 2) {
			const bool last = in[0] & 0x80;
			const int kind = in[0] & 0x0F;
			std::uint64_t size = in[1] & 0x7F;
			std::size_t header = 2;
			if ((in[0] & 0x70) != 0 || (in[1] & 0x80) != 0) return fail("the server sent what a server may not");
			if (size >= 126) {
				header = size == 126 ? 4 : 10;
				if (in.size() < header) return;
				size = 0;
				for (std::size_t i = 2; i < header; ++i) size = size << 8 | in[i];
			}
			if (size > kLongest) return fail("too large a message from the server");
			if (in.size() < header + size) return;
			const auto from = in.begin() + static_cast<std::ptrdiff_t>(header), to = from + static_cast<std::ptrdiff_t>(size);
			const Bytes data(from, to);
			in.erase(in.begin(), to);

			enum { More = 0, Text = 1, Binary = 2, Close = 8, Ping = 9, Pong = 10 };
			if (kind >= Close && (!last || size > 125)) return fail("the server sent what a server may not");
			if (kind == Ping) {
				frame(Pong, data);
				continue;
			}
			if (kind == Pong) continue;
			if (kind == Close) {
				frame(Close, Bytes(data.begin(), data.begin() + static_cast<std::ptrdiff_t>(std::min<std::size_t>(size, 2))));
				write();
				return fail("the server closed the connection");
			}
			if (kind != (unfinished ? More : Binary)) return fail("the server sent what a server may not");
			message.insert(message.end(), data.begin(), data.end());
			if (message.size() > kLongest) return fail("too large a message from the server");
			unfinished = !last;
			if (!last) continue;
			messages.push_back(std::move(message));
			message.clear();
		}
	}

	void service()
	{
		if (socket == ENET_SOCKET_NULL) return;
		if (state == WebSocket::State::Connecting && Clock::now() >= deadline) return fail("the server does not answer");
		if (step == Step::Connecting) {
			enet_uint32 what = ENET_SOCKET_WAIT_SEND;
			if (enet_socket_wait(socket, &what, 0) < 0) return fail("cannot reach the server");
			if (!(what & ENET_SOCKET_WAIT_SEND)) return;
			int trouble = 0;
			if (enet_socket_get_option(socket, ENET_SOCKOPT_ERROR, &trouble) < 0 || trouble != 0) return fail("cannot reach the server");
			if (!url.secure) ask();
			else if (tls.start(url.host, *this)) step = Step::Securing;
			else return fail(tls.error());
		}
		if (step == Step::Securing) {
			const Tls::Step done = tls.handshake();
			if (done == Tls::Step::Failed) return fail(tls.error());
			if (done == Tls::Step::Waiting) return;
			ask();
		}
		write();
		read();
		if (step == Step::Asking) hear_answer();
		if (step == Step::Talking) hear_frames();
		write();
	}
};

WebSocket::WebSocket() : w_(std::make_unique<Wire>()) {}
WebSocket::~WebSocket() { close(); }
const std::string& WebSocket::error() const { return w_->error; }

void WebSocket::open(const std::string& address)
{
	w_ = std::make_unique<Wire>();
	Wire& w = *w_;
	w.state = State::Connecting;
	static const bool started = enet_initialize() == 0;
	if (!started) return w.fail("no network");
	const auto url = parse(address, 80);
	if (!url) return w.fail("this is not an address of a server");
	if (url->secure && !Tls::available()) return w.fail("this program was built without wss://");
	w.url = *url;
	ENetAddress to{};
	to.port = static_cast<enet_uint16>(url->port);
	if (enet_address_set_host(&to, url->host.c_str()) < 0) return w.fail("unknown server " + url->host);
	w.socket = enet_socket_create(ENET_SOCKET_TYPE_STREAM);
	if (w.socket == ENET_SOCKET_NULL) return w.fail("cannot open a connection");
	enet_socket_set_option(w.socket, ENET_SOCKOPT_NONBLOCK, 1);
	enet_socket_set_option(w.socket, ENET_SOCKOPT_NODELAY, 1);
	if (enet_socket_connect(w.socket, &to) < 0) return w.fail("cannot reach the server");
	w.deadline = Clock::now() + kPatience;
}

WebSocket::State WebSocket::state()
{
	w_->service();
	return w_->state;
}

void WebSocket::send(const Bytes& message)
{
	if (w_->state != State::Open || message.size() > kLongest) return;
	w_->frame(0x2, message);
	w_->write();
}

std::optional<Bytes> WebSocket::receive()
{
	if (w_->messages.empty()) w_->service();
	if (w_->messages.empty()) return std::nullopt;
	Bytes m = std::move(w_->messages.front());
	w_->messages.pop_front();
	return m;
}

void WebSocket::close()
{
	if (w_->state == State::Open) {
		w_->frame(0x8, {});
		w_->write();
	}
	w_ = std::make_unique<Wire>();
}

std::string WebSocket::Url::text() const { return std::format("{}://{}:{}{}", secure ? "wss" : "ws", host, port, path); }

std::optional<WebSocket::Url> WebSocket::parse(const std::string& typed, int port)
{
	const auto first = typed.find_first_not_of(" \t\r\n");
	if (first == std::string::npos) return std::nullopt;
	std::string rest = typed.substr(first, typed.find_last_not_of(" \t\r\n") - first + 1);
	Url url;
	url.port = port;
	if (const auto scheme = rest.find("://"); scheme != std::string::npos) {
		const std::string name = lower(rest.substr(0, scheme));
		if (name != "ws" && name != "wss") return std::nullopt;
		url.secure = name == "wss";
		url.port = url.secure ? 443 : 80;
		rest.erase(0, scheme + 3);
	}
	if (const auto slash = rest.find('/'); slash != std::string::npos) {
		url.path = rest.substr(slash);
		rest.erase(slash);
	}
	if (std::ranges::any_of(url.path, [](unsigned char c) { return c <= ' ' || c == '#'; })) return std::nullopt;
	if (const auto colon = rest.rfind(':'); colon != std::string::npos) {
		const char *from = rest.data() + colon + 1, *to = rest.data() + rest.size();
		const auto [end, error] = std::from_chars(from, to, url.port);
		if (error != std::errc{} || end != to || url.port <= 0 || url.port > 65535) return std::nullopt;
		rest.erase(colon);
	}
	url.host = lower(rest);
	if (url.host.empty() || url.host.size() > 253) return std::nullopt;
	if (!std::ranges::all_of(url.host, [](unsigned char c) { return std::isalnum(c) || c == '.' || c == '-'; })) return std::nullopt;
	return url;
}

} // namespace blupi
