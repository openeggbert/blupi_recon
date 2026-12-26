// A session of up to four players as the SDL and CNA ports of the original
// game keep it: who is in it, who is refused, and the envelope around every
// message. How the packets travel is not its concern: see Carrier.
#pragma once

#include "net/connection.h"

#include <array>
#include <chrono>
#include <deque>
#include <map>
#include <optional>
#include <string>

namespace blupi {

// The other end of a way; what it means only its carrier knows.
using Peer = std::uintptr_t;

class Carrier {
public:
	virtual ~Carrier() = default;
	virtual void write(Peer to, const Bytes& packet, bool guaranteed) = 0;
	virtual void dismiss(Peer peer) = 0;                    // Once what was written to it is away.
	// Gives a packet to all others in the session itself, if it can.
	virtual bool write_to_all(const Bytes& packet, bool guaranteed) { (void)packet, (void)guaranteed; return false; }
	// By what the members know that a packet comes straight from this one; 0: it never does.
	virtual std::uint32_t address_of(Peer) const { return 0; }
};

class Session {
public:
	enum class Game : std::uint32_t { First = 0x53423155, Second = 0x53423255 };      // The two never meet.
	static constexpr int kSeats = 4;
	static constexpr std::uint32_t kVersion = 2;
	enum class Kind : std::uint32_t { Hello = 1, Welcome, Refuse, Members, Data, Query, Answer, Gone };
	static constexpr std::size_t kHeader = 44;

	// `content`: see net/fingerprint.h.
	Session(Carrier& carrier, Game game, std::uint64_t content) : carrier_(carrier), game_(game), content_(content) {}

	void hold(const std::string& name);
	void ask_to_join(Peer holder, const std::string& player);      // Then `active` or `error`.
	void close();

	bool active() const { return active_; }
	bool holding() const { return holding_; }
	bool started() const { return started_; }
	std::uint32_t id() const { return id_; }
	std::uint32_t epoch() const { return epoch_; }          // Tells this session from others.
	const std::string& name() const { return name_; }
	int player_count() const;
	Game game() const { return game_; }
	std::uint64_t content() const { return content_; }
	std::string error;                                      // Why it did not work.

	// What the carrier has to tell.
	void arrived(Peer who) { peers_.emplace(who, 0U); }
	bool knows(Peer who) const { return peers_.contains(who); }
	bool known_address(std::uint32_t address) const;
	void left(Peer who);                                    // For the holder: one is gone.
	void lost(const std::string& why);                      // The session itself is gone.
	// `given_to_all`: the carrier has already given it to everybody.
	void accept(Peer from, const std::uint8_t* packet, std::size_t size, bool guaranteed, bool given_to_all = false);

	void send(const Bytes& message, bool guaranteed);
	std::optional<Connection::Received> next();

	Bytes packet(Kind kind, std::uint32_t origin, std::uint32_t sequence, const void* body, std::size_t size) const;
	// A packet of this game, or nothing.
	struct Opened { Kind kind; std::uint32_t epoch, origin, sequence; const std::uint8_t* body; std::size_t size; bool same_version, same_content; };
	std::optional<Opened> open(const std::uint8_t* packet, std::size_t size) const;

private:
	void to_all(const Bytes& packet, bool guaranteed = true, Peer except = 0);
	void tell_members();
	void refuse(Peer peer, const char* why);
	void gone(std::uint32_t who);

	Carrier& carrier_;
	Game game_;
	std::uint64_t content_;
	bool holding_ = false, active_ = false, started_ = false;
	std::uint32_t epoch_ = 0, id_ = 0, next_id_ = 2, sequence_ = 0;
	std::string name_;
	Peer holder_ = 0;                                       // For who joined.
	std::map<Peer, std::uint32_t> peers_;                   // For the holder: the number of each; 0: not admitted yet.
	std::array<std::uint32_t, kSeats> members_{}, addresses_{};
	std::map<std::uint32_t, std::uint32_t> heard_;          // The last sequence number of each member.
	std::deque<Connection::Received> waiting_, early_;
	std::chrono::steady_clock::time_point since_ = std::chrono::steady_clock::now();
};

// Numbers of four bytes, the lowest first.
void put32(Bytes& b, std::size_t at, std::uint32_t n);
std::uint32_t get32(const std::uint8_t* b, std::size_t at);
// A text of at most 100 bytes that ends with its only zero.
bool is_text(const std::uint8_t* b, std::size_t size);

} // namespace blupi
