#include "net_enet/tls.h"

#ifndef BLUPI_HAS_TLS

namespace blupi {

struct Tls::State { std::string error = "this program was built without wss://"; };
Tls::Tls() : s_(std::make_unique<State>()) {}
Tls::~Tls() = default;
bool Tls::available() { return false; }
bool Tls::start(const std::string&, Wire&) { return false; }
Tls::Step Tls::handshake() { return Step::Failed; }
int Tls::write(const std::uint8_t*, std::size_t) { return kBroken; }
int Tls::read(std::uint8_t*, std::size_t) { return kBroken; }
void Tls::stop() {}
const std::string& Tls::error() const { return s_->error; }

} // namespace blupi

#else

#include <algorithm>
#include <cstdlib>
#include <format>
#include <initializer_list>

#include <mbedtls/error.h>
#include <mbedtls/net_sockets.h>
extern "C" {        // Unlike the others this header does not say so itself.
#include <mbedtls/psa_util.h>
}
#include <mbedtls/ssl.h>
#include <mbedtls/x509_crt.h>
#include <psa/crypto.h>
#ifdef _WIN32
#include <windows.h>
#include <wincrypt.h>
#endif

namespace blupi {
namespace {

std::string text_of(int code)
{
	char text[160];
	mbedtls_strerror(code, text, sizeof(text));
	return text;
}

// What all connections share, for as long as the program runs.
struct Shared {
	mbedtls_ssl_config config;
	mbedtls_x509_crt trusted;
	bool system_judges = false;     // Windows checks the certificate, after the handshake.
	std::string error;

	Shared()
	{
		mbedtls_ssl_config_init(&config);
		mbedtls_x509_crt_init(&trusted);
		if (psa_crypto_init() != PSA_SUCCESS) {
			error = "no secure random numbers on this system";
			return;
		}
		find_trusted();
		if (!error.empty()) return;
		if (const int code = mbedtls_ssl_config_defaults(&config, MBEDTLS_SSL_IS_CLIENT, MBEDTLS_SSL_TRANSPORT_STREAM, MBEDTLS_SSL_PRESET_DEFAULT); code != 0) {
			error = std::format("no TLS ({})", text_of(code));
			return;
		}
		mbedtls_ssl_conf_rng(&config, mbedtls_psa_get_random, MBEDTLS_PSA_RANDOM_STATE);
		mbedtls_ssl_conf_authmode(&config, system_judges ? MBEDTLS_SSL_VERIFY_OPTIONAL : MBEDTLS_SSL_VERIFY_REQUIRED);
		if (!system_judges) mbedtls_ssl_conf_ca_chain(&config, &trusted, nullptr);
	}

private:
	bool file(const char* path) { return mbedtls_x509_crt_parse_file(&trusted, path) >= 0 && trusted.version != 0; }
	bool folder(const char* path) { return mbedtls_x509_crt_parse_path(&trusted, path) >= 0 && trusted.version != 0; }
	void find_trusted()
	{
		const char *own_file = std::getenv("SSL_CERT_FILE"), *own_folder = std::getenv("SSL_CERT_DIR");
		const bool has_file = own_file && *own_file, has_folder = own_folder && *own_folder;
		if (has_file || has_folder) {
			const bool one = has_file && file(own_file), other = has_folder && folder(own_folder);
			if (!one && !other) error = "no certificates in SSL_CERT_FILE or SSL_CERT_DIR";
			return;
		}
#ifdef _WIN32
		system_judges = true;
#else
		// Where the distributions keep them.
		for (const char* path : { "/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt", "/etc/ssl/ca-bundle.pem",
				"/etc/pki/ca-trust/extracted/pem/tls-ca-bundle.pem", "/etc/ssl/cert.pem" })
			if (file(path)) return;
		for (const char* path : { "/etc/ssl/certs", "/etc/pki/tls/certs" })
			if (folder(path)) return;
		error = "no trusted certificates on this system (set SSL_CERT_FILE)";
#endif
	}
};

Shared& shared()
{
	static Shared s;
	return s;
}

std::string why_not_trusted(std::uint32_t flags)
{
	if (flags & MBEDTLS_X509_BADCERT_NOT_TRUSTED) return "the server's certificate is not trusted";
	if (flags & MBEDTLS_X509_BADCERT_CN_MISMATCH) return "the server's certificate is for another name";
	if (flags & MBEDTLS_X509_BADCERT_EXPIRED) return "the server's certificate has expired";
	if (flags & MBEDTLS_X509_BADCERT_FUTURE) return "the server's certificate is not valid yet";
	return "the server's certificate is not valid";
}

#ifdef _WIN32
// Windows judges the certificates that the server sent. Nothing: they are good.
std::string windows_judges(const mbedtls_x509_crt* chain, const std::string& host)
{
	if (!chain) return "the server sent no certificate";
	const HCERTSTORE store = CertOpenStore(CERT_STORE_PROV_MEMORY, 0, 0, CERT_STORE_CREATE_NEW_FLAG, nullptr);
	if (!store) return "cannot check the server's certificate";
	PCCERT_CONTEXT own = nullptr;
	for (const mbedtls_x509_crt* c = chain; c; c = c->next)
		CertAddEncodedCertificateToStore(store, X509_ASN_ENCODING, c->raw.p, static_cast<DWORD>(c->raw.len), CERT_STORE_ADD_ALWAYS, c == chain ? &own : nullptr);

	std::string why = "cannot check the server's certificate";
	CERT_CHAIN_PARA wanted{};
	wanted.cbSize = sizeof(wanted);
	char usage_text[] = szOID_PKIX_KP_SERVER_AUTH;
	LPSTR usage = usage_text;
	wanted.RequestedUsage.dwType = USAGE_MATCH_TYPE_AND;
	wanted.RequestedUsage.Usage.cUsageIdentifier = 1;
	wanted.RequestedUsage.Usage.rgpszUsageIdentifier = &usage;
	PCCERT_CHAIN_CONTEXT found = nullptr;
	if (own && CertGetCertificateChain(nullptr, own, nullptr, store, &wanted, 0, nullptr, &found)) {
		const DWORD harmless = CERT_TRUST_IS_NOT_TIME_NESTED | CERT_TRUST_REVOCATION_STATUS_UNKNOWN | CERT_TRUST_IS_OFFLINE_REVOCATION;
		const DWORD trust = found->TrustStatus.dwErrorStatus & ~harmless;
		std::wstring name(host.begin(), host.end());        // Names of servers are ASCII.
		SSL_EXTRA_CERT_CHAIN_POLICY_PARA server{};
		server.cbSize = sizeof(server);
		server.dwAuthType = AUTHTYPE_SERVER;
		server.pwszServerName = name.data();
		CERT_CHAIN_POLICY_PARA policy{};
		policy.cbSize = sizeof(policy);
		policy.pvExtraPolicyPara = &server;
		CERT_CHAIN_POLICY_STATUS status{};
		status.cbSize = sizeof(status);
		if (trust & CERT_TRUST_IS_REVOKED) why = "the server's certificate has been revoked";
		else if (trust & (CERT_TRUST_IS_PARTIAL_CHAIN | CERT_TRUST_IS_UNTRUSTED_ROOT | CERT_TRUST_IS_NOT_SIGNATURE_VALID | CERT_TRUST_IS_EXPLICIT_DISTRUST | CERT_TRUST_IS_CYCLIC)) why = why_not_trusted(MBEDTLS_X509_BADCERT_NOT_TRUSTED);
		else if (trust & CERT_TRUST_IS_NOT_TIME_VALID) why = why_not_trusted(MBEDTLS_X509_BADCERT_EXPIRED);
		else if (trust != CERT_TRUST_NO_ERROR) why = std::format("the server's certificate is not valid (Windows trust 0x{:08X})", trust);
		else if (CertVerifyCertificateChainPolicy(CERT_CHAIN_POLICY_SSL, found, &policy, &status)) {
			if (status.dwError == 0) why.clear();
			else if (status.dwError == static_cast<DWORD>(CERT_E_CN_NO_MATCH)) why = why_not_trusted(MBEDTLS_X509_BADCERT_CN_MISMATCH);
			else why = std::format("the server's certificate is not valid (Windows error 0x{:08X})", status.dwError);
		}
		CertFreeCertificateChain(found);
	}
	if (own) CertFreeCertificateContext(own);
	CertCloseStore(store, 0);
	return why;
}
#endif

int put(void* wire, const unsigned char* data, std::size_t size)
{
	const int n = static_cast<Tls::Wire*>(wire)->put(data, size);
	return n > 0 ? n : n == 0 ? MBEDTLS_ERR_SSL_WANT_WRITE : MBEDTLS_ERR_NET_SEND_FAILED;
}

int take(void* wire, unsigned char* data, std::size_t size)
{
	const int n = static_cast<Tls::Wire*>(wire)->take(data, size);
	if (n > 0) return n;
	return n == 0 ? MBEDTLS_ERR_SSL_WANT_READ : n == Tls::kClosed ? 0 : MBEDTLS_ERR_NET_RECV_FAILED;
}

bool is_waiting(int code) { return code == MBEDTLS_ERR_SSL_WANT_READ || code == MBEDTLS_ERR_SSL_WANT_WRITE; }

} // namespace

struct Tls::State {
	mbedtls_ssl_context ssl;
	bool open = false;
	std::size_t owed = 0;           // The length of a write that has to come again.
	std::string host, error;

	State() { mbedtls_ssl_init(&ssl); }
	~State() { mbedtls_ssl_free(&ssl); }
	int broken(int code)
	{
		error = code == MBEDTLS_ERR_NET_SEND_FAILED || code == MBEDTLS_ERR_NET_RECV_FAILED ? "the connection to the server broke"
			: std::format("the secure connection broke ({})", text_of(code));
		return kBroken;
	}
};

Tls::Tls() : s_(std::make_unique<State>()) {}
Tls::~Tls() { stop(); }
bool Tls::available() { return true; }
const std::string& Tls::error() const { return s_->error; }

bool Tls::start(const std::string& host, Wire& wire)
{
	s_ = std::make_unique<State>();
	if (!shared().error.empty()) {
		s_->error = shared().error;
		return false;
	}
	int code = mbedtls_ssl_setup(&s_->ssl, &shared().config);
	if (code == 0) code = mbedtls_ssl_set_hostname(&s_->ssl, host.c_str());
	if (code != 0) {
		s_->broken(code);
		return false;
	}
	mbedtls_ssl_set_bio(&s_->ssl, &wire, put, take, nullptr);
	s_->host = host;
	return true;
}

Tls::Step Tls::handshake()
{
	if (s_->open) return Step::Done;
	const int code = mbedtls_ssl_handshake(&s_->ssl);
	if (is_waiting(code)) return Step::Waiting;
	if (code == MBEDTLS_ERR_X509_CERT_VERIFY_FAILED || code == MBEDTLS_ERR_SSL_BAD_CERTIFICATE) s_->error = why_not_trusted(mbedtls_ssl_get_verify_result(&s_->ssl));
	else if (code == MBEDTLS_ERR_SSL_CONN_EOF) s_->error = "the server closed the secure connection";
	else if (code == MBEDTLS_ERR_SSL_INVALID_RECORD || code == MBEDTLS_ERR_SSL_BAD_PROTOCOL_VERSION) s_->error = "the server does not speak wss:// here (try ws://)";
	else if (code != 0) s_->broken(code);
	if (code != 0) return Step::Failed;
#ifdef _WIN32
	if (shared().system_judges) s_->error = windows_judges(mbedtls_ssl_get_peer_cert(&s_->ssl), s_->host);
	if (!s_->error.empty()) return Step::Failed;
#endif
	s_->open = true;
	return Step::Done;
}

int Tls::write(const std::uint8_t* data, std::size_t size)
{
	if (!s_->open) return kBroken;
	std::size_t length = s_->owed;
	if (length == 0) {
		const int most = mbedtls_ssl_get_max_out_record_payload(&s_->ssl);
		length = most > 0 ? std::min(size, static_cast<std::size_t>(most)) : size;
	}
	const int n = mbedtls_ssl_write(&s_->ssl, data, length);
	const bool again = is_waiting(n) || n == MBEDTLS_ERR_SSL_RECEIVED_NEW_SESSION_TICKET;
	s_->owed = again ? length : 0;
	if (again) return 0;
	return n >= 0 ? n : s_->broken(n);
}

int Tls::read(std::uint8_t* data, std::size_t size)
{
	if (!s_->open) return kBroken;
	for (int round = 0; round < 8; ++round) {
		const int n = mbedtls_ssl_read(&s_->ssl, data, size);
		if (n > 0) return n;
		if (is_waiting(n)) return 0;
		if (n == 0 || n == MBEDTLS_ERR_SSL_PEER_CLOSE_NOTIFY || n == MBEDTLS_ERR_SSL_CONN_EOF) return kClosed;
		if (n != MBEDTLS_ERR_SSL_RECEIVED_NEW_SESSION_TICKET) return s_->broken(n);
	}
	return 0;
}

void Tls::stop()
{
	if (s_->open) mbedtls_ssl_close_notify(&s_->ssl);       // As well as it can: what is under it closes next.
	s_ = std::make_unique<State>();
}

} // namespace blupi

#endif
