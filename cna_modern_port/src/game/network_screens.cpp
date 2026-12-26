// The way to a mission with other players: connections, sessions, the lobby.
#include "game/screen.h"

#include <deque>

namespace blupi {
namespace {

// The list of sessions, or back to the connections if there is none to be had.
void look_for_sessions(Game& game)
{
	const auto sessions = game.connection.find_sessions();
	game.sessions = sessions.value_or(std::vector<std::string>{});
	game.open(sessions ? ScreenId::Sessions : ScreenId::Connections);
}

class ConnectionsScreen : public ListScreen {
public:
	ConnectionsScreen(Game& game, ScreenId id) : ListScreen(game, id, { 190, 122 }, 45)
	{
		set_items(game.connection.services());
		button(Act::Confirm).enabled = !items().empty();
	}
	void act(Act a, int index) override
	{
		if (a == Act::Cancel) return game_.open(ScreenId::Players);
		ListScreen::act(a, index);
	}

private:
	void confirm(int chosen) override
	{
		if (game_.connection.connect(chosen)) look_for_sessions(game_);
		else game_.open(id_);
	}
};

class SessionsScreen : public ListScreen {
public:
	SessionsScreen(Game& game, ScreenId id) : ListScreen(game, id, { 170, 122 }, 50)
	{
		set_items(game.sessions);
		button(Act::Confirm).enabled = !items().empty();
	}
	void act(Act a, int index) override
	{
		switch (a) {
		case Act::NewSession: return game_.open(ScreenId::NewSession);
		case Act::Refresh: return look_for_sessions(game_);
		case Act::Cancel: return game_.open(ScreenId::Connections);
		default: return ListScreen::act(a, index);
		}
	}

private:
	void confirm(int chosen) override
	{
		if (game_.connection.join(chosen, game_.player.name)) game_.open(ScreenId::Lobby);
		else look_for_sessions(game_);
	}
};

class NewSessionScreen : public Screen {
public:
	NewSessionScreen(Game& game, ScreenId id) : Screen(game, id) { tick(); }
	bool edit(KeyCode k) override { return field_.key(k); }
	void type(char c) override { field_.type(c); }
	bool writes() const override { return true; }
	void tick() override
	{
		field_.tick();
		button(Act::Confirm).enabled = !field_.text().empty();
	}
	void act(Act a, int) override
	{
		if (a == Act::Cancel) look_for_sessions(game_);
		if (a != Act::Confirm || field_.text().empty()) return;
		if (game_.connection.create(field_.text(), game_.player.name)) game_.open(ScreenId::Lobby);
		else look_for_sessions(game_);
	}
	void draw(Page& page) const override { field_.draw(page.out, page.font, { kViewWidth / 2, 232 }); }

private:
	TextField field_;
};

class LobbyScreen : public Screen {
public:
	LobbyScreen(Game& game, ScreenId id) : Screen(game, id), net_(game.connection)
	{
		game.lobby = { .mission = game.player.network_mission, .players = {} };
		show_mission();
		if (net_.is_host()) game.lobby.players[0] = { .present = true, .id = net_.my_id(), .name = game.player.name.substr(0, 19) };
		else net_.send(encode(JoinMessage{ net_.my_id(), game.player.name }), true);
		update();
	}

	bool edit(KeyCode k) override { return field_.key(k); }
	void type(char c) override { field_.type(c); }
	bool writes() const override { return true; }

	void tick() override
	{
		field_.tick();
		while (const auto received = net_.receive()) {
			const auto m = decode_lobby_message(received->message);
			if (m && !std::visit([this](const auto& message) { return receive(message); }, *m)) return;
		}
		button(Act::Send).enabled = !field_.text().empty();
	}

	void act(Act a, int index) override
	{
		Lobby& lobby = game_.lobby;
		LobbyPlayer& p = lobby.players[static_cast<std::size_t>(index)];
		switch (a) {
		case Act::Choose:
			p.team = (p.team + 1) % kTeams;
			tell(TeamMessage{ net_.my_id(), p.team });
			break;
		case Act::Ready:
			p.ready = !p.ready;
			tell(ReadyMessage{ net_.my_id(), p.ready });
			break;
		case Act::Previous:
		case Act::Next: {
			const int step = (a == Act::Next ? 1 : -1) * (game_.keys().has(Key::Jump) ? 10 : 1);
			lobby.mission = std::clamp(lobby.mission + step, 1, game_.world.data.rules.network_mission_count);
			show_mission();
			net_.send(encode(lobby), true);
			break;
		}
		case Act::Send: return send_chat();
		case Act::Start:
			game_.start_network_mission();
			return game_.open(ScreenId::Play);
		case Act::Cancel:
			net_.send(encode(LeaveMessage{ net_.my_id(), net_.is_host() }), true);
			net_.leave();
			return look_for_sessions(game_);
		default: return;
		}
		update();
	}

	void draw(Page& page) const override
	{
		if (game_.mission_found && game_.map()) page.out.push_back(MapDraw{ layout().places.at("map") });
		page.centred({ 479, 217 }, page.texts.fill(text_id::kLobbyMission, game_.lobby.mission));
		for (std::size_t i = 0; i < kTeams; ++i)
			if (const LobbyPlayer& p = game_.lobby.players[i]; p.present) page.text({ 130, 110 + 42 * static_cast<int>(i) }, p.name);
		for (std::size_t i = 0; i < chat_.size(); ++i) page.text({ 80, 323 + 12 * static_cast<int>(i) }, chat_[i], TextStyle::Little);
		field_.draw(page.out, page.font, layout().places.at("words"));
	}

private:
	static constexpr std::size_t kChatLines = 6;

	// The host tells everybody everything; the others tell the host their part.
	void tell(const LobbyMessage& mine) { net_.send(net_.is_host() ? encode(game_.lobby) : encode(mine), true); }

	void show_mission()
	{
		game_.player.network_mission = game_.lobby.mission;
		game_.mission_found = game_.load_official(game_.world.data.rules.network_missions + game_.lobby.mission);
	}

	void update()
	{
		const Lobby& lobby = game_.lobby;
		constexpr int kTeamSprite = 114, kReadySprite = 97, kNotReadySprite = 96;
		for (int i = 0; i < kTeams; ++i) {
			const LobbyPlayer& p = lobby.players[static_cast<std::size_t>(i)];
			Button& team = button(Act::Choose, i);
			Button& ready = button(Act::Ready, i);
			team.hidden = ready.hidden = !p.present;
			const bool me = p.id == net_.my_id();
			team.enabled = me && !p.ready;
			ready.enabled = me;
			team.set_sprite(kTeamSprite + p.team);
			ready.set_sprite(p.ready ? kReadySprite : kNotReadySprite);
		}
		Button& previous = button(Act::Previous);
		Button& next = button(Act::Next);
		Button& start = button(Act::Start);
		previous.hidden = next.hidden = start.hidden = !net_.is_host();
		start.enabled = lobby.all_ready();
		previous.enabled = lobby.mission > 1 && !lobby.all_ready();
		next.enabled = lobby.mission < game_.world.data.rules.network_mission_count && !lobby.all_ready();
		if (game_.mission_found) game_.make_lobby_map();
	}

	void add_chat(std::string line)
	{
		if (chat_.size() == kChatLines) chat_.pop_front();
		chat_.push_back(std::move(line));
		game_.play_sound(Sound::Treasure, { kViewWidth / 2, kViewHeight / 2 });
	}

	void send_chat()
	{
		if (field_.text().empty()) return;
		const LobbyPlayer* me = game_.lobby.find(net_.my_id());
		const std::string line = std::format("<{}> {}", me ? me->name : "", field_.text());
		add_chat(line);
		net_.send(encode(ChatMessage{ net_.my_id(), line }), true);
		field_.clear();
	}

	// Each says whether the lobby still stands.
	bool receive(const CloseMessage&) { return end(); }
	bool receive(const StartMessage&)
	{
		game_.start_network_mission();
		game_.open(ScreenId::Play);
		return false;
	}
	bool receive(const JoinMessage& m)
	{
		const auto free = std::ranges::find(game_.lobby.players, false, &LobbyPlayer::present);
		if (!net_.is_host() || free == game_.lobby.players.end()) return true;
		*free = { .present = true, .id = m.id, .team = static_cast<int>(free - game_.lobby.players.begin()), .name = m.name };
		net_.send(encode(game_.lobby), true);
		update();
		return true;
	}
	bool receive(const Lobby& m)
	{
		game_.lobby = m;
		show_mission();
		update();
		return true;
	}
	bool receive(const TeamMessage& m)
	{
		if (LobbyPlayer* p = game_.lobby.find(m.id)) p->team = std::clamp(m.team, 0, kTeams - 1);
		update();
		return true;
	}
	bool receive(const ReadyMessage& m)
	{
		if (LobbyPlayer* p = game_.lobby.find(m.id)) p->ready = m.ready;
		update();
		return true;
	}
	bool receive(const LeaveMessage& m)
	{
		if (m.host) return end();
		if (LobbyPlayer* p = game_.lobby.find(m.id)) p->present = false;
		update();
		return true;
	}
	bool receive(const ChatMessage& m) { add_chat(m.text); return true; }

	bool end()
	{
		net_.leave();
		look_for_sessions(game_);
		return false;
	}

	Connection& net_;
	TextField field_;
	std::deque<std::string> chat_;
};

} // namespace

std::unique_ptr<Screen> make_network_screen(Game& game, ScreenId id)
{
	switch (id) {
	case ScreenId::Connections: return std::make_unique<ConnectionsScreen>(game, id);
	case ScreenId::Sessions: return std::make_unique<SessionsScreen>(game, id);
	case ScreenId::NewSession: return std::make_unique<NewSessionScreen>(game, id);
	default: return std::make_unique<LobbyScreen>(game, id);
	}
}

} // namespace blupi
