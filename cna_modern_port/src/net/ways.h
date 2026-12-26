// Several ways to other players, offered in one list.
#pragma once

#include "net/connection.h"

#include <memory>

namespace blupi {

class Ways final : public Connection {
public:
	void add(std::unique_ptr<Connection> way) { ways_.push_back(std::move(way)); }

	std::vector<std::string> services() override
	{
		std::vector<std::string> all;
		offered_.clear();
		for (const auto& way : ways_) {
			int number = 0;
			for (std::string& name : way->services()) {
				all.push_back(std::move(name));
				offered_.push_back({ way.get(), number++ });
			}
		}
		return all;
	}
	bool connect(int service) override
	{
		if (service < 0 || service >= static_cast<int>(offered_.size())) return false;
		chosen_->leave();
		chosen_ = offered_[static_cast<std::size_t>(service)].way;
		return chosen_->connect(offered_[static_cast<std::size_t>(service)].number);
	}
	std::optional<std::vector<std::string>> find_sessions() override { return chosen_->find_sessions(); }
	bool join(int session, const std::string& player) override { return chosen_->join(session, player); }
	bool create(const std::string& session, const std::string& player) override { return chosen_->create(session, player); }
	void leave() override { chosen_->leave(); }
	bool is_host() const override { return chosen_->is_host(); }
	std::uint32_t my_id() const override { return chosen_->my_id(); }
	void send(const Bytes& message, bool guaranteed) override { chosen_->send(message, guaranteed); }
	std::optional<Received> receive() override { return chosen_->receive(); }

private:
	struct Offered { Connection* way; int number; };
	std::vector<std::unique_ptr<Connection>> ways_;
	std::vector<Offered> offered_;
	NoConnection none_;
	Connection* chosen_ = &none_;
};

} // namespace blupi
