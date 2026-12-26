#include "net_enet/room_connection.h"

#include <algorithm>
#include <format>
#include <random>
#include <thread>

namespace blupi {
namespace {

using Clock = std::chrono::steady_clock;

constexpr std::chrono::seconds kJoinPatience{ 10 };
// Before each packet, as the ports do it: must it arrive, and has the server
// itself given it to everybody?
constexpr std::uint8_t kGuaranteed = 1, kGivenToAll = 2;

Bytes marked(std::uint8_t mark, const Bytes& packet)
{
	Bytes b{ mark };
	b.insert(b.end(), packet.begin(), packet.end());
	return b;
}

} // namespace

RoomConnection::RoomConnection(Session::Game game, const std::string& family, std::uint64_t content, Options options)
	: kind_of_game_(std::format("blupi-sdl3/{}/{}/{}.{}/{:016x}", game == Session::Game::First ? "sb1" : "sb2", family, static_cast<std::uint32_t>(game), Session::kVersion, content))
	, options_(std::move(options)), session_(*this, game, content)
{
}

RoomConnection::~RoomConnection() { leave(); }

std::vector<std::string> RoomConnection::services()
{
	places_.clear();
	const auto offer = [&](const RoomServer::Invitation& where) {
		if (std::ranges::none_of(places_, [&](const Place& p) { return p.where.room == where.room; })) places_.push_back({ "Internet: room " + where.room, where });
	};
	if (!server_.room().empty()) offer({ connected_to_, server_.room() });
	if (const auto room = RoomServer::room_name(options_.room)) offer({ options_.server, *room });
	if (const auto invitation = RoomServer::invitation(pasted ? pasted() : "")) offer({ invitation->server.empty() ? options_.server : invitation->server, invitation->room });
	places_.push_back({ "Internet: a new room", { options_.server, "" } });
	std::vector<std::string> names;
	for (const Place& p : places_) names.push_back(p.text);
	return names;
}

bool RoomConnection::connect(int service)
{
	if (service < 0 || service >= static_cast<int>(places_.size())) return false;
	const RoomServer::Invitation where = places_[static_cast<std::size_t>(service)].where;
	leave();
	listed_.clear();
	if (server_.connected() && connected_to_ == where.server && !where.room.empty() && server_.room() == where.room) return true;
	bool ok = (server_.connected() && connected_to_ == where.server) || server_.connect(where.server, options_.password, kind_of_game_);
	connected_to_ = where.server;
	if (ok) ok = where.room.empty() ? server_.make_room() : server_.enter_room(where.room);
	error_ = ok ? "" : server_.error();
	return ok;
}

std::optional<std::vector<std::string>> RoomConnection::find_sessions()
{
	const auto found = server_.sessions();
	if (!found) {
		error_ = server_.error();
		return std::nullopt;
	}
	listed_ = *found;
	std::vector<std::string> names;
	for (const RoomServer::Listed& s : listed_) names.push_back(s.name);
	return names;
}

bool RoomConnection::create(const std::string& name, const std::string& player)
{
	leave();
	error_.clear();
	if (name.empty() || name.size() > 99 || player.size() > 19) return false;
	RoomServer::SessionId id{};
	std::random_device random;
	std::ranges::generate(id, [&] { return static_cast<std::uint8_t>(random()); });
	if (!server_.hold_session(id, name, Session::kSeats)) {
		error_ = server_.error();
		return false;
	}
	session_.hold(name);
	return true;
}

bool RoomConnection::join(int number, const std::string& player)
{
	leave();
	error_.clear();
	if (number < 0 || number >= static_cast<int>(listed_.size()) || player.size() > 19) return false;
	const auto holder = server_.join_session(listed_[static_cast<std::size_t>(number)].id);
	if (!holder) {
		error_ = server_.error();
		return false;
	}
	holder_ = *holder;
	session_.error.clear();
	session_.ask_to_join(holder_, player);
	const auto deadline = Clock::now() + kJoinPatience;
	while (!session_.active() && session_.error.empty() && Clock::now() < deadline) {
		service();
		std::this_thread::sleep_for(std::chrono::milliseconds(1));
	}
	if (session_.active()) return true;
	error_ = session_.error.empty() ? "join timed out" : session_.error;
	leave();
	return false;
}

void RoomConnection::leave()
{
	if (session_.holding()) server_.stop_holding();
	else if (holder_ != 0) server_.leave_session();
	holder_ = 0;
	session_.close();
	server_.forget_events();        // Those of the session that is over.
}

void RoomConnection::write(Peer to, const Bytes& packet, bool guaranteed)
{
	const Bytes b = marked(guaranteed ? kGuaranteed : 0, packet);
	if (session_.holding()) server_.send(RoomServer::Route::ToOne, static_cast<std::uint32_t>(to), b, guaranteed);
	else server_.send(RoomServer::Route::ToHolder, 0, b, guaranteed);
}

bool RoomConnection::write_to_all(const Bytes& packet, bool guaranteed)
{
	server_.send(RoomServer::Route::ToAll, 0, marked(static_cast<std::uint8_t>((guaranteed ? kGuaranteed : 0) | kGivenToAll), packet), guaranteed);
	return true;
}

void RoomConnection::service()
{
	while (auto event = server_.next()) {
		using enum RoomServer::Event::Kind;
		switch (event->kind) {
		case Arrived:
			// The server asks whether it may come in; the session itself then
			// decides, when it says who it is.
			if (!session_.holding()) break;
			server_.admit(event->who);
			session_.arrived(event->who);
			break;
		case Left:
			if (session_.holding()) session_.left(event->who);
			break;
		case Ended:
			session_.lost("the session has ended");
			break;
		case Message:
			if (event->message.empty()) break;
			if (session_.holding() ? !session_.knows(event->who) : event->who != holder_ && !session_.known_address(event->who)) break;
			session_.accept(event->who, event->message.data() + 1, event->message.size() - 1, (event->message[0] & kGuaranteed) != 0, (event->message[0] & kGivenToAll) != 0);
			break;
		}
	}
}

std::optional<Connection::Received> RoomConnection::receive()
{
	service();
	return session_.next();
}

} // namespace blupi
