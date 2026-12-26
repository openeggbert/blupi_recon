// Players who reach each other through a room of a Free Direct server on the
// Internet, also those of the SDL and CNA ports of the original game.
#pragma once

#include "net_enet/room_server.h"
#include "net_enet/session.h"

#include <functional>

namespace blupi {

class RoomConnection final : public Connection, private Carrier {
public:
	struct Options {
		std::string server;             // Name or address, or ws://... or wss://...
		std::string password;
		std::string room;               // To be entered; nothing: a new one is made.
	};
	// `family`: "blupi" or "eggbert", see net/fingerprint.h for this and `content`.
	RoomConnection(Session::Game game, const std::string& family, std::uint64_t content, Options options);
	~RoomConnection() override;

	// Where an invitation may be waiting: the clipboard.
	std::function<std::string()> pasted;

	std::vector<std::string> services() override;
	bool connect(int service) override;
	std::optional<std::vector<std::string>> find_sessions() override;
	bool join(int session, const std::string& player) override;
	bool create(const std::string& session, const std::string& player) override;
	void leave() override;

	bool is_host() const override { return session_.holding(); }
	std::uint32_t my_id() const override { return session_.id(); }
	void send(const Bytes& message, bool guaranteed) override { session_.send(message, guaranteed); }
	std::optional<Received> receive() override;

	const std::string& room() const { return server_.room(); }      // Where we are, to be told to others.
	const std::string& error() const { return error_; }
	bool by_datagrams() const { return server_.by_datagrams(); }

private:
	void write(Peer to, const Bytes& packet, bool guaranteed) override;
	void dismiss(Peer peer) override { server_.refuse(static_cast<std::uint32_t>(peer)); }
	bool write_to_all(const Bytes& packet, bool guaranteed) override;
	std::uint32_t address_of(Peer peer) const override { return static_cast<std::uint32_t>(peer); }
	void service();

	struct Place { std::string text; RoomServer::Invitation where; };       // No room: a new one.
	std::string kind_of_game_;
	Options options_;
	RoomServer server_;
	Session session_;
	std::vector<Place> places_;
	std::vector<RoomServer::Listed> listed_;
	std::uint32_t holder_ = 0;
	std::string connected_to_, error_;
};

} // namespace blupi
