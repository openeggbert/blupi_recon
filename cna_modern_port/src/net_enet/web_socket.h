// The client's side of a WebSocket (RFC 6455) that carries whole binary
// messages: ws://, and wss:// where Mbed TLS is compiled in. It waits for
// nothing; whoever uses it asks it again and again.
#pragma once

#include "core/binary.h"

#include <memory>
#include <optional>
#include <string>

namespace blupi {

class WebSocket {
public:
	enum class State { Closed, Connecting, Open, Failed };

	WebSocket();
	~WebSocket();

	void open(const std::string& url);              // Then `state` tells.
	State state();
	void send(const Bytes& message);
	std::optional<Bytes> receive();
	void close();
	const std::string& error() const;

	struct Url { bool secure = false; std::string host; int port = 0; std::string path = "/"; std::string text() const; };
	// An address as people write it: a name or a number, with or without a
	// port, or a whole ws:// or wss:// address. A name alone means `port`.
	static std::optional<Url> parse(const std::string& text, int port);

private:
	struct Wire;
	std::unique_ptr<Wire> w_;
};

} // namespace blupi
