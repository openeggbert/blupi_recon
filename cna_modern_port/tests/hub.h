// Players in one program, as if they sat at computers on a network.
#pragma once

#include "game/disk_storage.h"
#include "net/connection.h"

#include <algorithm>
#include <deque>
#include <map>
#include <memory>
#include <mutex>

namespace blupi {

class HubConnection;

struct Hub {
	std::recursive_mutex busy;              // Everybody may play in a thread of their own.
	struct Session { std::string name; std::vector<HubConnection*> members; };
	std::vector<std::unique_ptr<Session>> sessions;
	std::uint32_t next_id = 1;
};

class HubConnection final : public Connection {
public:
	explicit HubConnection(Hub& hub) : hub_(hub) {}
	~HubConnection() override { leave(); }

	std::vector<std::string> services() override { return { "Hub" }; }
	bool connect(int service) override { return service == 0; }
	std::optional<std::vector<std::string>> find_sessions() override
	{
		const std::scoped_lock lock(hub_.busy);
		std::vector<std::string> names;
		for (const auto& s : hub_.sessions) names.push_back(s->name);
		return names;
	}
	bool join(int session, const std::string&) override
	{
		const std::scoped_lock lock(hub_.busy);
		if (session < 0 || session >= static_cast<int>(hub_.sessions.size())) return false;
		enter(*hub_.sessions[static_cast<std::size_t>(session)], false);
		return true;
	}
	bool create(const std::string& session, const std::string&) override
	{
		const std::scoped_lock lock(hub_.busy);
		hub_.sessions.push_back(std::make_unique<Hub::Session>(Hub::Session{ session, {} }));
		enter(*hub_.sessions.back(), true);
		return true;
	}
	void leave() override
	{
		const std::scoped_lock lock(hub_.busy);
		if (!session_) return;
		std::erase(session_->members, this);
		if (session_->members.empty()) std::erase_if(hub_.sessions, [&](const auto& s) { return s.get() == session_; });
		session_ = nullptr;
		inbox_.clear();
	}
	bool is_host() const override { return host_; }
	std::uint32_t my_id() const override { return id_; }
	void send(const Bytes& message, bool) override
	{
		const std::scoped_lock lock(hub_.busy);
		if (!session_) return;
		for (HubConnection* other : session_->members)
			if (other != this) other->inbox_.push_back({ id_, message });
	}
	std::optional<Received> receive() override
	{
		const std::scoped_lock lock(hub_.busy);
		if (inbox_.empty()) return std::nullopt;
		Received r = std::move(inbox_.front());
		inbox_.pop_front();
		return r;
	}

private:
	void enter(Hub::Session& s, bool host)
	{
		const std::scoped_lock lock(hub_.busy);
		leave();
		session_ = &s;
		s.members.push_back(this);
		host_ = host;
		id_ = hub_.next_id++;
	}

	Hub& hub_;
	Hub::Session* session_ = nullptr;
	std::deque<Received> inbox_;
	std::uint32_t id_ = 0;
	bool host_ = false;
};

// The installed game from the disk; what players write stays in memory.
class GameOnDisk final : public Storage {
public:
	explicit GameOnDisk(const std::string& game) : disk_(game, "") {}
	std::optional<Bytes> read(Folder folder, const std::string& name) override
	{
		if (!ours(folder)) return disk_.read(folder, name);
		const auto it = files_.find({ folder, name });
		return it == files_.end() ? std::nullopt : std::optional(it->second);
	}
	bool write(Folder folder, const std::string& name, const Bytes& bytes) override
	{
		if (ours(folder)) files_[{ folder, name }] = bytes;
		return ours(folder);
	}
	void remove(Folder folder, const std::string& name) override { files_.erase({ folder, name }); }
	std::vector<std::string> list(Folder folder, const std::string& ending) override
	{
		std::vector<std::string> names;
		for (const auto& [key, bytes] : files_)
			if (key.first == folder && key.second.ends_with(ending)) names.push_back(key.second);
		return names;
	}

private:
	static bool ours(Folder f) { return f == Folder::User || f == Folder::Exchange; }
	DiskStorage disk_;
	std::map<std::pair<Folder, std::string>, Bytes> files_;
};

} // namespace blupi
