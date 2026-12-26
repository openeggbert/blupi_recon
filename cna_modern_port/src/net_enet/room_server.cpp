#include "net_enet/room_server.h"

#include "net_enet/session.h"

#include <enet/enet.h>

#include <algorithm>
#include <cctype>
#include <charconv>
#include <string_view>
#include <thread>

namespace blupi {
namespace {

using Clock = std::chrono::steady_clock;
using std::chrono::milliseconds;

constexpr std::uint32_t kMagic = 0x4C524446;    // "FDRL"
constexpr std::uint32_t kVersion = 1;
constexpr milliseconds kPatience{ 8000 };
enum Message : std::uint8_t {
	Hello = 0x01, CreateRoom, JoinRoom, ListSessions, HostSession, CloseSession, JoinSession, LeaveSession, Admit, Refuse, Data,
	Welcome = 0x81, Error, RoomCreated, RoomJoined, SessionList, SessionHosted, SessionJoined, PeerJoined, PeerLeft, SessionEnded, Deliver,
};

// What sessions of this game are to the server, which does not look at it:
// the number under which the ports list theirs.
constexpr std::array<std::uint8_t, 16> kApplication{ 'B', 'L', 'U', 'P', 'I', '-', 'S', 'D', 'L', '3', '-', 'P', 'O', 'R', 'T', 1 };

struct Writer {
	Bytes b;
	explicit Writer(Message kind) : b{ kind } {}
	Writer& number(std::uint32_t n, int size)
	{
		for (int i = 0; i < size; ++i) b.push_back(static_cast<std::uint8_t>(n >> (8 * i)));
		return *this;
	}
	Writer& text(const std::string& s)
	{
		number(static_cast<std::uint32_t>(s.size()), 2);
		b.insert(b.end(), s.begin(), s.end());
		return *this;
	}
	template <typename Range> Writer& bytes(const Range& r)
	{
		b.insert(b.end(), r.begin(), r.end());
		return *this;
	}
};

struct Reader {
	const Bytes& b;
	std::size_t at = 1;
	bool ok = true;
	std::uint32_t number(std::size_t size)
	{
		std::uint32_t n = 0;
		if (at + size > b.size()) ok = false;
		if (!ok) return 0;
		for (std::size_t i = 0; i < size; ++i) n |= static_cast<std::uint32_t>(b[at++]) << (8 * i);
		return n;
	}
	std::string text()
	{
		std::string s;
		for (std::uint32_t left = number(2); ok && left > 0; --left) s += static_cast<char>(number(1));
		return s;
	}
	std::array<std::uint8_t, 16> sixteen()
	{
		std::array<std::uint8_t, 16> a{};
		for (std::uint8_t& x : a) x = static_cast<std::uint8_t>(number(1));
		return a;
	}
	Bytes rest() const { return at <= b.size() ? Bytes(b.begin() + static_cast<std::ptrdiff_t>(at), b.end()) : Bytes{}; }
};

} // namespace

// --- Beside the connection: single packets for what need not arrive, so
// that one that is lost does not hold up those after it.
struct RoomServer::Datagrams {
	static constexpr std::uint32_t kMark = 0x55524446;      // "FDRU"
	static constexpr std::size_t kLongest = 1200;
	enum Kind : std::uint8_t { Bind = 0x01, Data = 0x02, BindAnswer = 0x81, Deliver = 0x82 };

	ENetSocket socket = ENET_SOCKET_NULL;
	ENetAddress server{};
	std::array<std::uint8_t, 16> token{};
	enum class State { Asking, Works, DoesNot } state = State::Asking;
	Clock::time_point since = Clock::now(), asked{};

	Datagrams(const std::string& host, int port, const std::array<std::uint8_t, 16>& t) : token(t)
	{
		state = State::DoesNot;
		if (port == 0 || enet_address_set_host(&server, host.c_str()) != 0) return;
		server.port = static_cast<enet_uint16>(port);
		socket = enet_socket_create(ENET_SOCKET_TYPE_DATAGRAM);
		ENetAddress any{ ENET_HOST_ANY, 0 };
		if (socket == ENET_SOCKET_NULL || enet_socket_bind(socket, &any) < 0 || enet_socket_set_option(socket, ENET_SOCKOPT_NONBLOCK, 1) < 0) return;
		state = State::Asking;
	}
	Datagrams(const Datagrams&) = delete;
	Datagrams& operator=(const Datagrams&) = delete;
	~Datagrams() { if (socket != ENET_SOCKET_NULL) enet_socket_destroy(socket); }

	bool send(Kind kind, const Bytes& body)
	{
		Bytes d(4);
		put32(d, 0, kMark);
		d.insert(d.end(), token.begin(), token.end());
		d.push_back(kind);
		d.insert(d.end(), body.begin(), body.end());
		if (d.size() > kLongest) return false;
		ENetBuffer b;
		b.data = d.data();
		b.dataLength = d.size();
		return enet_socket_send(socket, &server, &b, 1) == static_cast<int>(d.size());
	}
	// Says who it is until the server knows, and now and then afterwards, so
	// that a router on the way does not forget.
	void service()
	{
		const auto now = Clock::now();
		if (state == State::Asking && now - since > milliseconds(3000)) state = State::DoesNot;
		if (state == State::DoesNot || now - asked < milliseconds(state == State::Works ? 15000 : 250)) return;
		asked = now;
		send(Bind, {});
	}
	std::optional<Event> receive()
	{
		while (socket != ENET_SOCKET_NULL) {
			std::array<std::uint8_t, kLongest + 1> d{};
			ENetAddress from{};
			ENetBuffer b;
			b.data = d.data();
			b.dataLength = d.size();
			const int n = enet_socket_receive(socket, &from, &b, 1);
			if (n <= 0) break;
			if (from.host != server.host || from.port != server.port || n < 5 || get32(d.data(), 0) != kMark) continue;
			if (d[4] == BindAnswer && state == State::Asking) state = State::Works;
			if (d[4] == Deliver && n >= 9) return Event{ Event::Kind::Message, get32(d.data(), 5), Bytes(d.begin() + 9, d.begin() + n) };
		}
		return std::nullopt;
	}
};

RoomServer::RoomServer() = default;
RoomServer::~RoomServer() { disconnect(); }

bool RoomServer::by_datagrams() const { return datagrams_ && datagrams_->state == Datagrams::State::Works; }

bool RoomServer::hear(const Bytes& message, std::uint8_t awaited, Bytes& answer)
{
	if (message.empty()) return false;
	const std::uint8_t kind = message[0];
	if (awaited != 0 && kind == awaited) {
		answer = message;
		return true;
	}
	Reader r{ message };
	switch (kind) {
	case PeerJoined:
	case PeerLeft:
		if (const std::uint32_t who = r.number(4); r.ok) events_.push_back({ kind == PeerJoined ? Event::Kind::Arrived : Event::Kind::Left, who, {} });
		break;
	case SessionEnded: events_.push_back({ Event::Kind::Ended, 0, {} }); break;
	case Deliver:
		if (const std::uint32_t who = r.number(4); r.ok) events_.push_back({ Event::Kind::Message, who, r.rest() });
		break;
	case Error: {
		const std::uint32_t question = r.number(1);
		r.number(2);
		error_ = r.text();
		if (error_.empty()) error_ = "the server refused the request";
		return awaited != 0 && question != 0;           // An answer too, though an empty one.
	}
	default: break;         // Late, to a question nobody waits for any more.
	}
	return false;
}

std::optional<Bytes> RoomServer::ask(const Bytes& question, std::uint8_t awaited)
{
	error_.clear();
	socket_.send(question);
	const auto deadline = Clock::now() + kPatience;
	while (Clock::now() < deadline) {
		while (const auto message = socket_.receive()) {
			Bytes answer;
			if (!hear(*message, awaited, answer)) continue;
			return answer.empty() ? std::nullopt : std::optional(answer);
		}
		if (socket_.state() != WebSocket::State::Open) {
			error_ = socket_.error().empty() ? "not connected to the server" : socket_.error();
			connected_ = false;
			return std::nullopt;
		}
		std::this_thread::sleep_for(milliseconds(1));
	}
	error_ = "the server does not answer";
	return std::nullopt;
}

bool RoomServer::connect(const std::string& address, const std::string& password, const std::string& kind_of_game)
{
	disconnect();
	const auto url = WebSocket::parse(address, kDefaultPort);
	if (!url) {
		error_ = "this is not an address of a server";
		return false;
	}
	socket_.open(url->text());
	while (socket_.state() == WebSocket::State::Connecting) std::this_thread::sleep_for(milliseconds(1));
	if (socket_.state() != WebSocket::State::Open) {
		error_ = socket_.error();
		return false;
	}
	const auto answer = ask(Writer(Hello).number(kMagic, 4).number(kVersion, 2).text(kind_of_game).text(password).text("blupi-modern").b, Welcome);
	if (!answer) return false;
	Reader r{ *answer };
	r.number(2);            // Its version of the protocol,
	r.number(4);            // our number at it,
	const std::uint32_t flags = r.number(1);        // and what it can do.
	connected_ = r.ok;
	if (!connected_) error_ = "the server's answer is not understood";
	if (constexpr std::uint32_t kTakesDatagrams = 2; connected_ && (flags & kTakesDatagrams) != 0) {
		const int port = static_cast<int>(r.number(2));
		const auto token = r.sixteen();
		if (r.ok) datagrams_ = std::make_unique<Datagrams>(url->host, port, token);
		if (datagrams_) datagrams_->service();
	}
	return connected_;
}

bool RoomServer::make_room()
{
	const auto answer = ask(Writer(CreateRoom).b, RoomCreated);
	if (answer) room_ = Reader{ *answer }.text();
	return answer.has_value();
}

bool RoomServer::enter_room(const std::string& name)
{
	const auto answer = ask(Writer(JoinRoom).text(name).b, RoomJoined);
	if (answer) room_ = Reader{ *answer }.text();
	return answer.has_value();
}

std::optional<std::vector<RoomServer::Listed>> RoomServer::sessions()
{
	const std::uint32_t question = ++last_question_;
	for (auto answer = ask(Writer(ListSessions).number(question, 4).b, SessionList); answer; answer = ask(Writer(ListSessions).number(question, 4).b, SessionList)) {
		Reader r{ *answer };
		if (r.number(4) != question) continue;          // To an earlier question.
		std::vector<Listed> found;
		for (std::uint32_t left = r.number(2); left > 0 && r.ok; --left) {
			Listed s;
			s.id = r.sixteen();
			r.sixteen();
			s.most_players = r.number(4);
			s.players = r.number(4);
			s.name = r.text();
			if (r.ok) found.push_back(std::move(s));
		}
		return found;
	}
	return std::nullopt;
}

bool RoomServer::hold_session(const SessionId& id, const std::string& name, std::uint32_t most_players)
{
	return ask(Writer(HostSession).bytes(id).bytes(kApplication).number(most_players, 4).number(1, 4).text(name).b, SessionHosted).has_value();
}

std::optional<std::uint32_t> RoomServer::join_session(const SessionId& id)
{
	const auto answer = ask(Writer(JoinSession).bytes(id).b, SessionJoined);
	if (!answer) return std::nullopt;
	return Reader{ *answer }.number(4);
}

void RoomServer::stop_holding() { socket_.send(Writer(CloseSession).b); }
void RoomServer::leave_session() { socket_.send(Writer(LeaveSession).b); }
void RoomServer::admit(std::uint32_t who) { socket_.send(Writer(Admit).number(who, 4).b); }
void RoomServer::refuse(std::uint32_t who) { socket_.send(Writer(Refuse).number(who, 4).b); }

void RoomServer::send(Route route, std::uint32_t to, const Bytes& message, bool guaranteed)
{
	if (!connected_) return;
	const Bytes b = Writer(Data).number(static_cast<std::uint32_t>(route), 1).number(to, 4).bytes(message).b;
	if (!guaranteed && by_datagrams() && datagrams_->send(Datagrams::Data, Bytes(b.begin() + 1, b.end()))) return;
	socket_.send(b);
}

void RoomServer::service()
{
	if (!connected_) return;
	Bytes nothing;
	while (const auto message = socket_.receive()) hear(*message, 0, nothing);
	if (datagrams_) {
		while (auto event = datagrams_->receive()) events_.push_back(std::move(*event));
		datagrams_->service();
	}
	if (socket_.state() == WebSocket::State::Open) return;
	connected_ = false;
	error_ = socket_.error();
	events_.push_back({ Event::Kind::Ended, 0, {} });
}

std::optional<RoomServer::Event> RoomServer::next()
{
	if (events_.empty()) service();
	if (events_.empty()) return std::nullopt;
	Event e = std::move(events_.front());
	events_.pop_front();
	return e;
}

void RoomServer::forget_events()
{
	service();
	events_.clear();
}

void RoomServer::disconnect()
{
	datagrams_.reset();
	socket_.close();
	connected_ = false;
	room_.clear();
	events_.clear();
}

// --- Names of rooms

std::optional<std::string> RoomServer::room_name(const std::string& typed)
{
	std::string name;
	for (const char c : typed) {
		char up = static_cast<char>(std::toupper(static_cast<unsigned char>(c)));
		if (up == ' ' || up == '-' || up == '\t') continue;
		if (up == 'O') up = '0';                        // These look alike,
		if (up == 'I' || up == 'L') up = '1';           // and the names do without them.
		if (std::string_view("0123456789ABCDEFGHJKMNPQRSTVWXYZ").find(up) == std::string_view::npos) return std::nullopt;
		if (!name.empty() && name.size() % 6 == 5) name += '-';
		name += up;
	}
	return name.size() == 23 ? std::optional(name) : std::nullopt;
}

std::optional<RoomServer::Invitation> RoomServer::invitation(const std::string& text)
{
	// A link: ...?server=...&room=...
	const auto value_of = [&](std::string_view key) {
		std::string value;
		for (auto at = text.find(key); at != std::string::npos; at = text.find(key, at + 1)) {
			if (at == 0 || (text[at - 1] != '?' && text[at - 1] != '&')) continue;
			for (std::size_t i = at + key.size(); i < text.size(); ++i) {
				const char c = text[i];
				if (c == '&' || c == '#' || std::isspace(static_cast<unsigned char>(c))) break;
				unsigned code = 0;
				const char* hex = text.data() + i + 1;
				if (c == '%' && i + 2 < text.size() && std::from_chars(hex, hex + 2, code, 16).ptr == hex + 2) {
					value += static_cast<char>(code);
					i += 2;
				} else {
					value += c;
				}
			}
			break;
		}
		return value;
	};
	const std::string server = value_of("server="), named = value_of("room=");
	if (!server.empty() || !named.empty()) {
		const auto room = room_name(named);
		return room ? std::optional(Invitation{ server, *room }) : std::nullopt;
	}
	constexpr std::string_view blank = " \t\r\n";
	const auto first = text.find_first_not_of(blank);
	if (first == std::string::npos) return std::nullopt;
	if (const auto room = room_name(text.substr(first, text.find_last_not_of(blank) - first + 1))) return Invitation{ "", *room };
	// A word of a sentence, but only as the server writes it: not every word
	// of twenty letters is a room.
	std::string word;
	for (const char c : text + " ") {
		if (std::isalnum(static_cast<unsigned char>(c)) || c == '-') {
			word += c;
			continue;
		}
		if (word.size() == 23 && word[5] == '-' && word[11] == '-' && word[17] == '-')
			if (const auto room = room_name(word)) return Invitation{ "", *room };
		word.clear();
	}
	return std::nullopt;
}

} // namespace blupi
