// A game of this program and a game of the SDL/CNA port of the original in
// one session. The port's side is its own, unchanged network code: its
// session over ENet or a Free Direct server and its check of every message
// (port/common/net), driven here by games of the new code.
//   meet_ports [ws://<server>]     with a server: in a room of it, not by UDP
#include "net/fingerprint.h"
#include "net_enet/enet_connection.h"
#include "net_enet/room_connection.h"
#include "together.h"

#include "net/game_protocol.h"
#include "net/relay.h"
#include "net/session.h"
#include "net/websocket.h"

#include <mutex>
#include <random>
#include <set>

using namespace blupi;

namespace {

namespace port = blupi::net;
namespace wire = blupi::net::game;

int port_number = 0;
std::string server, room;                    // With a server: the room that the first player has made.
std::uint64_t content = 0;
const wire::Rules* rules = &wire::SB2;       // Of the port, for the game that is played.

// What CNetwork of the port does around its session (cnetwork.cpp).
class PortSide final : public Connection, public together::WatchesGame {
public:
	explicit PortSide(bool first) : first_(first)
	{
		session_.SetContent(content);
		if (!server.empty()) session_.UseRelay(&relay_);
	}

	std::vector<std::string> services() override { return { "Native network (UDP)" }; }
	bool connect(int) override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		if (server.empty()) return true;
		// PortNetworkSetServer and Compat of cnetwork.cpp.
		char kind[160];
		std::snprintf(kind, sizeof(kind), "blupi-sdl3/%s/%s/%u.%u/%016llx", rules->game, together::which.edition.family.c_str(), rules->protocol, wire::Version, static_cast<unsigned long long>(content));
		std::string url, id;
		if (!port::ServerUrl(server, false, url) || !relay_.Connect(url, "", kind)) return refused();
		if (!first_) return (port::RoomId(room, id) && relay_.JoinRoom(id)) || refused();
		if (!relay_.CreateRoom()) return refused();
		room = relay_.Room();
		return true;
	}
	std::optional<std::vector<std::string>> find_sessions() override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		if (!server.empty()) {
			listed_ = session_.List();
			std::vector<std::string> names;
			for (const auto& ad : listed_) names.push_back(ad.name);
			return names;
		}
		listed_ = session_.Discover(static_cast<std::uint16_t>(port_number), 300);
		for (auto& ad : session_.Probe({ { "127.0.0.1", static_cast<std::uint16_t>(port_number) } })) {
			const bool known = std::ranges::any_of(listed_, [&](const port::Advertisement& other) { return other.epoch == ad.epoch; });
			if (!known) listed_.push_back(std::move(ad));
		}
		std::vector<std::string> names;
		for (const auto& ad : listed_) names.push_back(ad.name);
		return names;
	}
	bool join(int session, const std::string& player) override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		started_ = false;
		return session >= 0 && session < static_cast<int>(listed_.size()) && session_.Join(listed_[static_cast<std::size_t>(session)], player, 8000);
	}
	bool create(const std::string& session, const std::string& player) override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		started_ = false;
		return session_.Create(static_cast<std::uint16_t>(port_number), session, player);
	}
	void leave() override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		session_.Close();
	}
	bool is_host() const override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		return session_.IsHost();
	}
	std::uint32_t my_id() const override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		return session_.Id();
	}

	void send(const Bytes& message, bool guaranteed) override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		if (!session_.Active()) return;
		Bytes bytes = message;
		wire::Context c = context(my_id(), guaranteed);
		if (bytes.size() == 28 && bytes[1] == 2) c.receiverHost = true;
		if (const char* reason = wire::Validate(bytes.data(), bytes.size(), c)) return rejected("sent by the game at the port's side", reason, bytes);
		wire::Canonicalise(bytes.data(), bytes.size());
		session_.Send(bytes.data(), bytes.size(), guaranteed);
		if (bytes.size() == 2 && bytes[1] == 7) start();
		++sent;
	}
	std::optional<Received> receive() override
	{
		const std::scoped_lock one_at_a_time(port_code_);
		session_.Service();
		port::Message m;
		while (session_.Receive(m)) waiting_.push_back(std::move(m));
		port::Departure d;
		while (session_.Departed(d)) {
			if (!d.hostLost && departed_.contains(d.member)) continue;      // Has said so already.
			port::Message gone;
			gone.origin = d.hostLost ? 1 : d.member;
			gone.reliable = true;
			if (started_) gone.bytes = { 4, 8, 0, 0 };
			else {
				gone.bytes.assign(12, 0);
				gone.bytes[0] = 12;
				gone.bytes[1] = 3;
				gone.bytes[4] = static_cast<std::uint8_t>(gone.origin);
				gone.bytes[8] = d.hostLost;
			}
			leaving_.insert(gone.origin);
			waiting_.push_back(std::move(gone));
		}
		while (!waiting_.empty()) {
			port::Message message = std::move(waiting_.front());
			waiting_.pop_front();
			const wire::Context c = context(message.origin, message.reliable, message.sequence == 0);
			if (const char* reason = wire::Validate(message.bytes.data(), message.bytes.size(), c)) {
				// Its own word that somebody has gone may come after theirs,
				// and what they sent by UDP after what they sent by TCP.
				if (message.sequence != 0 && !departed_.contains(message.origin)) rejected("received by the port", reason, message.bytes);
				continue;
			}
			const int kind = message.bytes[1];
			if ((message.bytes.size() == 12 && kind == 3) || (message.bytes.size() == 4 && (kind == 8 || kind == 9))) departed_.insert(message.origin);
			if (message.bytes.size() == 2 && message.bytes[1] == 7) start();
			++received;
			return Received{ message.origin, message.bytes };
		}
		return std::nullopt;
	}

	std::string why_not() const { return session_.Error(); }

	static inline long sent = 0, received = 0;

private:
	void start()
	{
		started_ = true;
		session_.Start();
	}
	wire::Context context(std::uint32_t origin, bool reliable, bool trusted = false) const
	{
		wire::Context c;
		c.rules = rules;
		c.origin = origin;
		c.local = session_.Id();
		c.receiverHost = session_.IsHost();
		c.started = started_;
		c.reliable = reliable;
		c.trusted = trusted;
		for (std::size_t i = 0; i < 4 && game; ++i) {
			const LobbyPlayer& p = game->lobby.players[i];
			c.players[i] = { p.present, p.ready, p.id, p.team };
		}
		c.known = [this](std::uint32_t id) { return session_.Knows(id) || leaving_.contains(id); };
		c.liveLift = [this](int slot) {
			if (!game || slot < 0 || slot >= EntityStore::size()) return false;
			const Entity& e = game->world.entities[slot];
			return e.kind != EntityKind::None && e.start != e.end;
		};
		return c;
	}
	static void rejected(const char* where, const char* reason, const Bytes& bytes)
	{
		std::string text = std::format("a message {} was refused ({}):", where, reason);
		for (const std::uint8_t b : bytes) text += std::format(" {:02x}", b);
		together::expect(false, text);
	}

	bool refused() const
	{
		together::expect(false, "the server refused the port: " + relay_.Error());
		return false;
	}

	// A port that joins a session does the work of all sessions of its program,
	// which is never more than one but here.
	static inline std::recursive_mutex port_code_;
	bool first_;
	port::Relay relay_;             // Outlives the session.
	port::Session session_{ rules->protocol, wire::Version };
	std::vector<port::Advertisement> listed_;
	std::deque<port::Message> waiting_;
	std::set<std::uint32_t> leaving_, departed_;
	bool started_ = false;
};

// Tells the others which room the new game has made.
class Telling final : public Connection {
public:
	explicit Telling(std::unique_ptr<RoomConnection> way) : way_(std::move(way)) {}
	std::vector<std::string> services() override { return way_->services(); }
	bool connect(int service) override
	{
		const bool ok = way_->connect(service);
		together::expect(ok, "the server refused the new game: " + way_->error());
		room = way_->room();
		return ok;
	}
	std::optional<std::vector<std::string>> find_sessions() override { return way_->find_sessions(); }
	bool join(int session, const std::string& player) override { return way_->join(session, player); }
	bool create(const std::string& session, const std::string& player) override { return way_->create(session, player); }
	void leave() override { way_->leave(); }
	bool is_host() const override { return way_->is_host(); }
	std::uint32_t my_id() const override { return way_->my_id(); }
	void send(const Bytes& message, bool guaranteed) override { way_->send(message, guaranteed); }
	std::optional<Received> receive() override { return way_->receive(); }

private:
	std::unique_ptr<RoomConnection> way_;
};

// A connection that comes into being when the player looks for one.
class Late final : public Connection, public together::WatchesGame {
public:
	explicit Late(std::function<std::unique_ptr<Connection>()> make) : make_(std::move(make)) {}
	std::vector<std::string> services() override
	{
		if (!way_) way_ = make_();
		if (auto* watcher = dynamic_cast<together::WatchesGame*>(way_.get())) watcher->game = game;
		return way_->services();
	}
	bool connect(int service) override { return way_->connect(service); }
	std::optional<std::vector<std::string>> find_sessions() override { return way_->find_sessions(); }
	bool join(int session, const std::string& player) override
	{
		const auto from = std::chrono::steady_clock::now();
		if (way_->join(session, player)) return true;
		std::string who = "the port's side", why;
		if (const auto* theirs = dynamic_cast<const PortSide*>(way_.get())) why = theirs->why_not();
		else if (const auto* ours = dynamic_cast<const EnetConnection*>(way_.get())) who = "the new game", why = ours->error();
		else if (const auto* in_room = dynamic_cast<const RoomConnection*>(way_.get())) who = "the new game", why = in_room->error();
		const auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - from).count();
		together::expect(false, std::format("{} joins session {} as {}: {} after {} ms", who, session, player, why, ms));
		return false;
	}
	bool create(const std::string& session, const std::string& player) override { return way_->create(session, player); }
	void leave() override { if (way_) way_->leave(); }
	bool is_host() const override { return way_ && way_->is_host(); }
	std::uint32_t my_id() const override { return way_ ? way_->my_id() : 0; }
	void send(const Bytes& message, bool guaranteed) override { if (way_) way_->send(message, guaranteed); }
	std::optional<Received> receive() override { return way_ ? way_->receive() : std::nullopt; }

private:
	std::function<std::unique_ptr<Connection>()> make_;
	std::unique_ptr<Connection> way_;
};

} // namespace

// Addresses, names of rooms and invitations are read as the port reads them.
void compare_reading()
{
	int compared = 0;
	const std::vector<std::string> servers{ "", " ", "example.org", " Example.ORG ", "example.org:80", "example.org:0", "example.org:65536", "example.org:", "example.org:8x", "ws://example.org", "wss://example.org",
		"WSS://a-b.c/path?x=1", "ws://a:1/ b", "ws://a#b", "http://example.org", "192.168.1.7", "192.168.1.7:51325", "exa_mple", "a b", "ws://", ":80", "wss://a:444/x/y", std::string(254, 'a') };
	for (const std::string& text : servers) {
		std::string theirs;
		if (!port::ServerUrl(text, false, theirs)) theirs = "no";
		const auto ours = blupi::WebSocket::parse(text, RoomServer::kDefaultPort);
		together::expect((ours ? ours->text() : "no") == theirs, std::format("the address \"{}\": {} and {}", text, ours ? ours->text() : "no", theirs));
		++compared;
	}
	const std::string room = "7KQ2M-X9ABC-DEFGH-JKMNP";
	std::vector<std::string> texts{ "", room, " " + room + "\n", "7kq2mx9abcdefghjkmnp", "7KQ2M X9ABC DEFGH JKMNP", "7KQ2M-X9ABC-DEFGH-JKMN", "7KQ2M-X9ABC-DEFGH-JKMNPQ", "OIL2M-X9ABC-DEFGH-JKMNP", "UUUUU-X9ABC-DEFGH-JKMNP",
		"Come to " + room + "!", "Come to 7kq2m-x9abc-defgh-jkmnp, please", "Come to 7KQ2MX9ABCDEFGHJKMNP", "https://example.org/?room=" + room, "https://example.org/?room=" + room + "&server=wss%3A%2F%2Fa.b", "https://e.org/?server=a.b&room=" + room + "#x",
		"?room=nothing", "?server=a.b", "xroom=" + room, "internationalisations", "a\"" + room + "\"" };
	std::mt19937 random(1);
	for (int i = 0; i < 20000; ++i) {
		std::string t = texts[random() % 20];
		for (unsigned n = random() % 3; n > 0 && !t.empty(); --n) t[random() % t.size()] = " -&?=%7KOo#."[random() % 12];
		texts.push_back(t);
	}
	for (const std::string& text : texts) {
		std::string theirs_id, their_server, their_room;
		const bool is_room = port::RoomId(text, theirs_id);
		const auto ours = RoomServer::room_name(text);
		together::expect(ours.value_or("no") == (is_room ? port::RoomIdText(theirs_id) : "no"), "the room \"" + text + "\"");
		port::Invite(text, their_server, their_room);
		const auto invited = RoomServer::invitation(text);      // A server alone is no invitation here.
		together::expect((invited ? invited->room : "") == their_room && (!invited || invited->server == their_server), std::format("the invitation \"{}\": {} at {}, {} at {}", text, invited ? invited->room : "no", invited ? invited->server : "", their_room, their_server));
		++compared;
	}
	std::cout << compared << " addresses, rooms and invitations read alike\n";
}

int main(int argc, char** argv)
{
	compare_reading();
	together::pause_between_ticks = std::chrono::milliseconds(3);
	port_number = 30000 + static_cast<int>(std::random_device{}() % 150) * 16;
	if (argc > 1) server = argv[1];
	const auto meet = [&](const char* name, const wire::Rules& of_the_port, const together::WhichGame& game) {
		const int before = together::failures;
		together::which = game;
		rules = &of_the_port;
		GameOnDisk data(game.folder);
		content = content_fingerprint(data, game.edition.data().rules, game.edition.family);
		const auto which = game.edition.first_game ? Session::Game::First : Session::Game::Second;
		const auto side = [&](bool of_port, bool first) -> std::unique_ptr<Connection> {
			if (of_port) return std::make_unique<PortSide>(first);
			if (server.empty()) return std::make_unique<EnetConnection>(which, content, port_number);
			auto way = std::make_unique<RoomConnection>(which, game.edition.family, content, RoomConnection::Options{ server, "", first ? "" : room });
			// The room is known only once the first player has made it.
			if (first) return std::make_unique<Telling>(std::move(way));
			return way;
		};
		// Who is at the port's side: each of two, the holder of four, and two of
		// his three guests. A holder and a guest of the port would try nothing of
		// ours, and ENet may keep any number of moves back between them (see
		// restless_link.cpp).
		for (const auto& [players, of_port] : { std::pair{ 2, 0b01 }, { 2, 0b10 }, { 4, 0b0001 }, { 4, 0b1010 } }) {
			together::play([&](int player) { return std::make_unique<Late>([&, of_port, player] { return side((of_port >> player & 1) != 0, player == 0); }); }, static_cast<std::size_t>(players));
			port_number += 2;
		}
		std::cout << std::format("{}: {} failures\n", name, together::failures - before);
	};
	meet("the second game", wire::SB2, {});
#ifdef SB1_DATA
	meet("the first game", wire::SB1, { Edition::first_blupi(), SB1_DATA });
#endif
	std::cout << std::format("the port's side sent {} messages and took {}\n", PortSide::sent, PortSide::received);
	return together::failures == 0 ? 0 : 1;
}
