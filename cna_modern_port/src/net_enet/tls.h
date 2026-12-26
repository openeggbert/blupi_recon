// An encrypted way over an open one, for wss:// addresses (Mbed TLS). It
// waits for nothing: each call does what can be done now.
//
// The certificate must be valid for the server's name and trusted by
// $SSL_CERT_FILE or $SSL_CERT_DIR where they are set, otherwise by the system:
// the certificates of the distribution, or the check that Windows does itself.
#pragma once

#include <cstddef>
#include <cstdint>
#include <memory>
#include <string>

namespace blupi {

class Tls {
public:
	static constexpr int kClosed = -1, kBroken = -2;        // Instead of a number of bytes.
	// What is under it. 0: nothing can be done now.
	struct Wire {
		virtual ~Wire() = default;
		virtual int put(const std::uint8_t* data, std::size_t size) = 0;
		virtual int take(std::uint8_t* data, std::size_t size) = 0;
	};

	Tls();
	~Tls();
	Tls(const Tls&) = delete;
	Tls& operator=(const Tls&) = delete;

	static bool available();                                // Was it compiled in?
	bool start(const std::string& host, Wire& wire);
	enum class Step { Waiting, Done, Failed };
	Step handshake();                                       // Done: the certificate is good, too.
	int write(const std::uint8_t* data, std::size_t size);  // After a 0 the same bytes come again.
	int read(std::uint8_t* data, std::size_t size);
	void stop();
	const std::string& error() const;

private:
	struct State;
	std::unique_ptr<State> s_;
};

} // namespace blupi
