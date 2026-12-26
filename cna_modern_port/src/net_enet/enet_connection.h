// Players who reach each other the way the SDL and CNA ports of the original
// game do: by UDP (ENet), on the local network or at an address. A game of
// this program and a game of those ports can be in one session.
#pragma once

#include "net_enet/session.h"

#include <memory>

namespace blupi {

class EnetConnection final : public Connection {
public:
	static constexpr int kDefaultPort = 28640;
	struct Address { std::string host; int port = kDefaultPort; };

	// `content`: see net/fingerprint.h. `port`: where sessions are held and
	// looked for on the local network. `elsewhere`: other computers to ask.
	EnetConnection(Session::Game game, std::uint64_t content, int port = kDefaultPort, std::vector<Address> elsewhere = {});
	~EnetConnection() override;

	std::vector<std::string> services() override;
	bool connect(int service) override { return service == 0; }
	std::optional<std::vector<std::string>> find_sessions() override;
	bool join(int session, const std::string& player) override;
	bool create(const std::string& session, const std::string& player) override;
	void leave() override;

	bool is_host() const override;
	std::uint32_t my_id() const override;
	void send(const Bytes& message, bool guaranteed) override;
	std::optional<Received> receive() override;

	const std::string& error() const;       // Why the last join or create did not work.
	static bool parse(const std::string& text, Address& out);       // "host" or "host:port"

private:
	struct Way;
	std::unique_ptr<Way> way_;
};

} // namespace blupi
