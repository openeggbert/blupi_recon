#include "net_enet/session.h"

#include <algorithm>
#include <cstring>
#include <iterator>

namespace blupi {
namespace {

using Clock = std::chrono::steady_clock;
using std::chrono::milliseconds;

// The envelope of the ports (their net/session.cpp): eleven numbers of four
// bytes, then the message.
constexpr std::uint32_t kMagic = 0x4e455431;
constexpr std::size_t kLongest = 200, kMostWaiting = 1024;
constexpr std::uint32_t kHolder = 1;

// Messages of the game that say somebody is gone (net/lobby.cpp, net/play.cpp).
Bytes leave_message(std::uint32_t who, bool holder)
{
	Bytes m(12);
	m[0] = 12;
	m[1] = 3;
	put32(m, 4, who);
	m[8] = holder;
	return m;
}
Bytes abandon_message() { return { 4, 8, 0, 0 }; }
bool is_start(const Bytes& m) { return m.size() == 2 && m[1] == 7; }
bool is_of_play(const Bytes& m) { return m[1] == 1 ? m.size() > 2 : m[1] == 12 || (m[1] >= 8 && m[1] <= 10); }

} // namespace

void put32(Bytes& b, std::size_t at, std::uint32_t n)
{
	for (std::size_t i = 0; i < 4; ++i) b[at + i] = static_cast<std::uint8_t>(n >> (8 * i));
}

std::uint32_t get32(const std::uint8_t* b, std::size_t at)
{
	std::uint32_t n = 0;
	for (std::size_t i = 0; i < 4; ++i) n |= static_cast<std::uint32_t>(b[at + i]) << (8 * i);
	return n;
}

bool is_text(const std::uint8_t* b, std::size_t size) { return size > 0 && size <= 100 && b[size - 1] == 0 && std::memchr(b, 0, size) == b + size - 1; }

Bytes Session::packet(Kind kind, std::uint32_t origin, std::uint32_t sequence, const void* body, std::size_t size) const
{
	Bytes b(kHeader + size);
	put32(b, 0, kMagic);
	put32(b, 4, static_cast<std::uint32_t>(game_));
	put32(b, 8, kVersion);
	put32(b, 12, static_cast<std::uint32_t>(kind));
	put32(b, 16, epoch_);
	put32(b, 20, origin);
	put32(b, 24, sequence);
	// The tick of the game, by which the ports measure how late messages come.
	put32(b, 28, static_cast<std::uint32_t>(std::chrono::duration_cast<milliseconds>(Clock::now() - since_).count() / 50));
	put32(b, 32, static_cast<std::uint32_t>(size));
	put32(b, 36, static_cast<std::uint32_t>(content_));
	put32(b, 40, static_cast<std::uint32_t>(content_ >> 32));
	if (size != 0) std::memcpy(b.data() + kHeader, body, size);
	return b;
}

std::optional<Session::Opened> Session::open(const std::uint8_t* b, std::size_t n) const
{
	if (n < kHeader || get32(b, 0) != kMagic || get32(b, 32) != n - kHeader) return std::nullopt;
	Opened p{ static_cast<Kind>(get32(b, 12)), get32(b, 16), get32(b, 20), get32(b, 24), b + kHeader, n - kHeader, false, false };
	p.same_version = get32(b, 4) == static_cast<std::uint32_t>(game_) && get32(b, 8) == kVersion;
	p.same_content = (get32(b, 36) | static_cast<std::uint64_t>(get32(b, 40)) << 32) == content_;
	return p;
}

int Session::player_count() const
{
	return static_cast<int>(std::ranges::count_if(members_, [](std::uint32_t m) { return m != 0; }));
}

bool Session::known_address(std::uint32_t address) const { return address != 0 && std::ranges::find(addresses_, address) != addresses_.end(); }

void Session::hold(const std::string& name)
{
	close();
	error.clear();
	holding_ = active_ = true;
	id_ = members_[0] = kHolder;
	name_ = name;
	epoch_ = static_cast<std::uint32_t>(Clock::now().time_since_epoch().count()) | 1U;
}

void Session::ask_to_join(Peer holder, const std::string& player)
{
	holder_ = holder;
	carrier_.write(holder, packet(Kind::Hello, 0, 0, player.c_str(), player.size() + 1), true);
}

void Session::close()
{
	holding_ = active_ = started_ = false;
	epoch_ = id_ = sequence_ = 0;
	next_id_ = 2;
	holder_ = 0;
	name_.clear();
	peers_.clear();
	members_ = {};
	addresses_ = {};
	heard_.clear();
	waiting_.clear();
	early_.clear();
}

void Session::to_all(const Bytes& b, bool guaranteed, Peer except)
{
	for (const auto& [peer, number] : peers_)
		if (number != 0 && peer != except) carrier_.write(peer, b, guaranteed);
}

// Who is in the session, how many messages each has sent, and how the others
// know what comes straight from them.
void Session::tell_members()
{
	Bytes b(48);
	for (std::size_t i = 0; i < kSeats; ++i) {
		put32(b, 4 * i, members_[i]);
		put32(b, 16 + 4 * i, members_[i] == id_ ? sequence_ : members_[i] != 0 ? heard_[members_[i]] : 0);
		for (const auto& [peer, number] : peers_)
			if (number != 0 && number == members_[i]) put32(b, 32 + 4 * i, carrier_.address_of(peer));
	}
	to_all(packet(Kind::Members, kHolder, 0, b.data(), b.size()));
}

void Session::refuse(Peer peer, const char* why)
{
	carrier_.write(peer, packet(Kind::Refuse, kHolder, 0, why, std::strlen(why) + 1), true);
	carrier_.dismiss(peer);
}

// The game is told in its own words that somebody is gone.
void Session::gone(std::uint32_t who)
{
	waiting_.push_back({ who, started_ ? abandon_message() : leave_message(who, who == kHolder) });
}

void Session::left(Peer peer)
{
	const auto it = peers_.find(peer);
	if (it == peers_.end()) return;
	const std::uint32_t who = it->second;
	peers_.erase(it);
	if (who == 0) return;
	gone(who);
	Bytes body(4);
	put32(body, 0, who);
	to_all(packet(Kind::Gone, kHolder, 0, body.data(), body.size()));
	std::ranges::replace(members_, who, 0U);
	tell_members();
}

void Session::lost(const std::string& why)
{
	if (!active_) {
		if (error.empty()) error = why;
		return;
	}
	active_ = false;
	error = why;
	if (!started_) return gone(kHolder);
	for (const std::uint32_t member : members_)
		if (member != 0 && member != id_) gone(member);
}

void Session::accept(Peer from, const std::uint8_t* b, std::size_t n, bool guaranteed, bool given_to_all)
{
	const auto p = open(b, n);
	if (!p) return;
	if (!p->same_version) {
		if (holding_) refuse(from, "protocol/version mismatch");
		else if (p->kind == Kind::Refuse) error = "protocol/version mismatch";
		return;
	}
	if (!p->same_content && p->kind != Kind::Refuse && p->kind != Kind::Query) {
		if (holding_) refuse(from, "different game edition or multiplayer maps");
		return;
	}
	const bool from_holder = !holding_ && p->origin == kHolder && from == holder_;
	if (holding_ && (p->kind == Kind::Hello || p->kind == Kind::Query)) {
		if (!is_text(p->body, p->size)) return refuse(from, "invalid name");
		std::uint32_t& number = peers_[from];
		if (number != 0) return;
		if (started_) return refuse(from, "session started");
		const auto seat = std::ranges::find(members_, 0U);
		if (seat == members_.end() && p->kind != Kind::Query) return refuse(from, "session full");
		if (p->kind == Kind::Hello) *seat = number = next_id_++;
		Bytes welcome(20 + name_.size() + 1);
		put32(welcome, 0, number);
		for (std::size_t i = 0; i < kSeats; ++i) put32(welcome, 4 + 4 * i, members_[i]);
		std::memcpy(welcome.data() + 20, name_.c_str(), name_.size() + 1);
		const bool query = p->kind == Kind::Query;
		carrier_.write(from, packet(query ? Kind::Answer : Kind::Welcome, kHolder, query ? 0 : sequence_, welcome.data(), welcome.size()), true);
		if (query) carrier_.dismiss(from);
		else tell_members();
		return;
	}
	if (!holding_ && p->kind == Kind::Refuse) {
		if (is_text(p->body, p->size)) error = reinterpret_cast<const char*>(p->body);
		return;
	}
	if (from_holder && p->kind == Kind::Welcome && p->size >= 21 && is_text(p->body + 20, p->size - 20)) {
		id_ = get32(p->body, 0);
		epoch_ = p->epoch;
		name_ = reinterpret_cast<const char*>(p->body + 20);
		for (std::size_t i = 0; i < kSeats; ++i) members_[i] = get32(p->body, 4 + 4 * i);
		heard_[kHolder] = p->sequence;
		active_ = id_ > kHolder && members_[0] == kHolder && std::ranges::find(members_, id_) != members_.end();
		return;
	}
	if (p->epoch != epoch_ || !active_) return;
	if (from_holder && p->kind == Kind::Members && p->size == 48) {
		for (std::size_t i = 0; i < kSeats; ++i) {
			members_[i] = get32(p->body, 4 * i);
			addresses_[i] = get32(p->body, 32 + 4 * i);
		}
		return;
	}
	if (from_holder && p->kind == Kind::Gone && p->size == 4) return gone(get32(p->body, 0));
	if (p->kind != Kind::Data || p->size < 2 || p->size > kLongest || p->sequence == 0) return;
	// Nobody speaks in another's name.
	if (holding_) {
		const auto it = peers_.find(from);
		if (it == peers_.end() || it->second == 0 || it->second != p->origin) return;
	} else {
		const auto seat = std::ranges::find(members_, p->origin);
		if (p->origin == 0 || p->origin == id_ || seat == members_.end()) return;
		const std::uint32_t address = addresses_[static_cast<std::size_t>(seat - members_.begin())];
		if (from != holder_ && (!given_to_all || address == 0 || address != from)) return;
	}
	heard_[p->origin] = std::max(heard_[p->origin], p->sequence);
	Connection::Received r{ p->origin, Bytes(p->body, p->body + p->size) };
	// What need not arrive does not wait for what must, and can come before
	// the start of the mission it speaks of.
	std::deque<Connection::Received>& queue = !started_ && is_of_play(r.message) ? early_ : waiting_;
	const bool start = is_start(r.message);
	// A game that does not listen: what need not arrive is dropped first.
	if (queue.size() < kMostWaiting || guaranteed) queue.push_back(std::move(r));
	if (start) {
		started_ = true;
		std::ranges::move(early_, std::back_inserter(waiting_));
		early_.clear();
	}
	if (holding_ && !given_to_all) to_all(Bytes(b, b + n), guaranteed, from);
}

void Session::send(const Bytes& message, bool guaranteed)
{
	if (!active_ || message.size() < 2 || message.size() > kLongest) return;
	const Bytes b = packet(Kind::Data, id_, ++sequence_, message.data(), message.size());
	// Before the start all goes by the holder: who is there can still change,
	// and everybody must see the lobby in the same order.
	if (!started_ || !carrier_.write_to_all(b, guaranteed)) {
		if (holding_) to_all(b, guaranteed);
		else carrier_.write(holder_, b, guaranteed);
	}
	if (is_start(message)) started_ = true;
}

std::optional<Connection::Received> Session::next()
{
	if (waiting_.empty()) return std::nullopt;
	Connection::Received r = std::move(waiting_.front());
	waiting_.pop_front();
	return r;
}

} // namespace blupi
