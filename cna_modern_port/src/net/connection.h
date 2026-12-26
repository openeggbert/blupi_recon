// A way to other players. The game knows only this; what is behind it (a
// server, the local network) is not its concern.
#pragma once

#include "core/binary.h"

#include <cstdint>
#include <optional>
#include <string>
#include <vector>

namespace blupi {

class Connection {
public:
	virtual ~Connection() = default;

	virtual std::vector<std::string> services() = 0;                    // The ways to connect that there are.
	virtual bool connect(int service) = 0;
	virtual std::optional<std::vector<std::string>> find_sessions() = 0;    // Nothing: it did not work.
	virtual bool join(int session, const std::string& player) = 0;
	virtual bool create(const std::string& session, const std::string& player) = 0;
	virtual void leave() = 0;

	virtual bool is_host() const = 0;
	virtual std::uint32_t my_id() const = 0;
	virtual void send(const Bytes& message, bool guaranteed) = 0;       // To all others.
	struct Received { std::uint32_t from; Bytes message; };
	virtual std::optional<Received> receive() = 0;
};

// Playing alone.
class NoConnection final : public Connection {
public:
	std::vector<std::string> services() override { return {}; }
	bool connect(int) override { return false; }
	std::optional<std::vector<std::string>> find_sessions() override { return std::nullopt; }
	bool join(int, const std::string&) override { return false; }
	bool create(const std::string&, const std::string&) override { return false; }
	void leave() override {}
	bool is_host() const override { return false; }
	std::uint32_t my_id() const override { return 0; }
	void send(const Bytes&, bool) override {}
	std::optional<Received> receive() override { return std::nullopt; }
};

} // namespace blupi
