/*
 * Tizen TV native pinned LAN HTTPS loopback proxy.
 * Control plane: http://127.0.0.1:37654/v1/{health,start,stop}
 * Data plane:    http://127.0.0.1:<ephemeral>/… forwarded to upstream HTTPS with leaf SHA-256 pin.
 *
 * Build with Tizen Studio (tv-samsung profile) — see README.md.
 */
#include <arpa/inet.h>
#include <errno.h>
#include <netdb.h>
#include <netinet/in.h>
#include <openssl/err.h>
#include <openssl/sha.h>
#include <openssl/ssl.h>
#include <openssl/x509.h>
#include <pthread.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

#define PLIX_CONTROL_HOST "127.0.0.1"
#define PLIX_CONTROL_PORT 37654
#define PLIX_LAN_TLS_SERVER_NAME "plix.local"
#define PLIX_READ_CHUNK 8192

typedef struct ProxyState {
  pthread_mutex_t lock;
  char upstream_base[512];
  char cert_sha256[65];
  int proxy_listen_fd;
  uint16_t proxy_port;
  pthread_t proxy_thread;
  bool proxy_running;
} ProxyState;

static ProxyState g_state;

static void normalize_hex_pin(const char *in, char *out65) {
  size_t i;
  for (i = 0; i < 64 && in[i]; i++) {
    char c = in[i];
    if (c >= 'A' && c <= 'F') {
      c = (char)(c - 'A' + 'a');
    }
    out65[i] = c;
  }
  out65[64] = '\0';
}

static bool pin_valid(const char *pin) {
  for (int i = 0; i < 64; i++) {
    char c = pin[i];
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) {
      return false;
    }
  }
  return pin[64] == '\0';
}

static bool cert_matches_pin(X509 *cert, const char *expected_pin) {
  unsigned char md[SHA256_DIGEST_LENGTH];
  unsigned int len = 0;
  if (!X509_digest(cert, EVP_sha256(), md, &len) || len != SHA256_DIGEST_LENGTH) {
    return false;
  }
  char hex[65];
  for (unsigned int i = 0; i < len; i++) {
    snprintf(hex + i * 2, 3, "%02x", md[i]);
  }
  hex[64] = '\0';
  return strcmp(hex, expected_pin) == 0;
}

static SSL *connect_pinned_tls(const char *host, uint16_t port, const char *expected_pin) {
  SSL_CTX *ctx = SSL_CTX_new(TLS_client_method());
  if (!ctx) {
    return NULL;
  }
  SSL_CTX_set_verify(ctx, SSL_VERIFY_NONE, NULL);
  SSL *ssl = SSL_new(ctx);
  BIO *bio = BIO_new_ssl_connect(ctx);
  BIO_get_ssl(bio, &ssl);
  SSL_set_mode(ssl, SSL_MODE_AUTO_RETRY);
  BIO_set_conn_hostname(bio, host);
  char portstr[8];
  snprintf(portstr, sizeof portstr, "%u", port);
  BIO_set_conn_port(bio, portstr);
  SSL_set_tlsext_host_name(ssl, PLIX_LAN_TLS_SERVER_NAME);
  if (BIO_do_connect(bio) <= 0) {
    BIO_free_all(bio);
    SSL_CTX_free(ctx);
    return NULL;
  }
  if (SSL_do_handshake(ssl) != 1) {
    BIO_free_all(bio);
    SSL_CTX_free(ctx);
    return NULL;
  }
  X509 *peer = SSL_get_peer_certificate(ssl);
  if (!peer || !cert_matches_pin(peer, expected_pin)) {
    if (peer) {
      X509_free(peer);
    }
    BIO_free_all(bio);
    SSL_CTX_free(ctx);
    return NULL;
  }
  X509_free(peer);
  (void)bio;
  (void)ctx;
  return ssl;
}

static void send_simple_response(int fd, int code, const char *body) {
  char header[256];
  snprintf(
    header,
    sizeof header,
    "HTTP/1.1 %d OK\r\nContent-Type: application/json\r\nContent-Length: %zu\r\nConnection: close\r\n\r\n",
    code,
    body ? strlen(body) : 0);
  send(fd, header, strlen(header), 0);
  if (body) {
    send(fd, body, strlen(body), 0);
  }
}

static void handle_client_request(int client_fd, const ProxyState *state) {
  char buf[PLIX_READ_CHUNK];
  ssize_t n = recv(client_fd, buf, sizeof buf - 1, 0);
  if (n <= 0) {
    close(client_fd);
    return;
  }
  buf[n] = '\0';
  char method[16] = {0};
  char path[1024] = {0};
  sscanf(buf, "%15s %1023s", method, path);
  const char *url_path = strchr(path, '/');
  if (!url_path) {
    close(client_fd);
    return;
  }

  char upstream_url[768];
  snprintf(upstream_url, sizeof upstream_url, "%s%s", state->upstream_base, url_path);

  char host[256] = {0};
  char portstr[16] = {0};
  if (strncmp(upstream_url, "https://", 8) != 0) {
    close(client_fd);
    return;
  }
  const char *host_start = upstream_url + 8;
  const char *slash = strchr(host_start, '/');
  char authority[256] = {0};
  size_t auth_len = slash ? (size_t)(slash - host_start) : strlen(host_start);
  if (auth_len >= sizeof authority) {
    close(client_fd);
    return;
  }
  memcpy(authority, host_start, auth_len);
  char *colon = strchr(authority, ':');
  uint16_t port = 443;
  if (colon) {
    *colon = '\0';
    strncpy(host, authority, sizeof host - 1);
    port = (uint16_t)atoi(colon + 1);
  } else {
    strncpy(host, authority, sizeof host - 1);
  }

  SSL *ssl = connect_pinned_tls(host, port, state->cert_sha256);
  if (!ssl) {
    send_simple_response(client_fd, 502, "{\"error\":\"upstream tls pin failed\"}");
    close(client_fd);
    return;
  }

  char req_line[1200];
  snprintf(req_line, sizeof req_line, "%s %s HTTP/1.1\r\n", method, slash ? slash : "/");
  SSL_write(ssl, req_line, (int)strlen(req_line));
  const char *hdr = strstr(buf, "\r\n");
  if (hdr) {
    SSL_write(ssl, hdr, (int)(n - (hdr - buf)));
  }
  char upstream_buf[PLIX_READ_CHUNK];
  int out_n;
  while ((out_n = SSL_read(ssl, upstream_buf, sizeof upstream_buf)) > 0) {
    send(client_fd, upstream_buf, (size_t)out_n, 0);
  }
  SSL_shutdown(ssl);
  SSL_free(ssl);
  close(client_fd);
}

static void *proxy_accept_loop(void *arg) {
  ProxyState *state = (ProxyState *)arg;
  while (state->proxy_running) {
    int client = accept(state->proxy_listen_fd, NULL, NULL);
    if (client < 0) {
      if (errno == EINTR) {
        continue;
      }
      break;
    }
    handle_client_request(client, state);
  }
  return NULL;
}

static bool start_proxy_server(ProxyState *state) {
  int fd = socket(AF_INET, SOCK_STREAM, 0);
  if (fd < 0) {
    return false;
  }
  int yes = 1;
  setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof yes);
  struct sockaddr_in addr;
  memset(&addr, 0, sizeof addr);
  addr.sin_family = AF_INET;
  addr.sin_port = htons(0);
  inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);
  if (bind(fd, (struct sockaddr *)&addr, sizeof addr) != 0) {
    close(fd);
    return false;
  }
  socklen_t len = sizeof addr;
  if (getsockname(fd, (struct sockaddr *)&addr, &len) != 0) {
    close(fd);
    return false;
  }
  if (listen(fd, 16) != 0) {
    close(fd);
    return false;
  }
  state->proxy_listen_fd = fd;
  state->proxy_port = ntohs(addr.sin_port);
  state->proxy_running = true;
  if (pthread_create(&state->proxy_thread, NULL, proxy_accept_loop, state) != 0) {
    close(fd);
    state->proxy_running = false;
    return false;
  }
  return true;
}

static void stop_proxy_server(ProxyState *state) {
  if (!state->proxy_running) {
    return;
  }
  state->proxy_running = false;
  if (state->proxy_listen_fd >= 0) {
    close(state->proxy_listen_fd);
    state->proxy_listen_fd = -1;
  }
  pthread_join(state->proxy_thread, NULL);
}

static void handle_control_client(int fd) {
  char buf[4096];
  ssize_t n = recv(fd, buf, sizeof buf - 1, 0);
  if (n <= 0) {
    close(fd);
    return;
  }
  buf[n] = '\0';
  if (strstr(buf, "GET /v1/health")) {
    send_simple_response(fd, 200, "{\"ok\":true}");
    close(fd);
    return;
  }
  if (strstr(buf, "POST /v1/stop")) {
    pthread_mutex_lock(&g_state.lock);
    stop_proxy_server(&g_state);
    pthread_mutex_unlock(&g_state.lock);
    send_simple_response(fd, 200, "{\"ok\":true}");
    close(fd);
    return;
  }
  if (strstr(buf, "POST /v1/start")) {
    const char *body = strstr(buf, "\r\n\r\n");
    body = body ? body + 4 : "";
    char upstream[512] = {0};
    char pin[80] = {0};
    sscanf(body, "{\"upstreamBaseUrl\":\"%511[^\"]\",\"certSha256\":\"%79[^\"]\"}", upstream, pin);
    char normalized[65];
    normalize_hex_pin(pin, normalized);
    if (!pin_valid(normalized) || upstream[0] == '\0') {
      send_simple_response(fd, 400, "{\"error\":\"invalid start payload\"}");
      close(fd);
      return;
    }
    pthread_mutex_lock(&g_state.lock);
    stop_proxy_server(&g_state);
    strncpy(g_state.upstream_base, upstream, sizeof g_state.upstream_base - 1);
    strncpy(g_state.cert_sha256, normalized, sizeof g_state.cert_sha256 - 1);
    if (!start_proxy_server(&g_state)) {
      pthread_mutex_unlock(&g_state.lock);
      send_simple_response(fd, 500, "{\"error\":\"proxy start failed\"}");
      close(fd);
      return;
    }
    char json[128];
    snprintf(
      json,
      sizeof json,
      "{\"proxyBaseUrl\":\"http://127.0.0.1:%u\"}",
      (unsigned)g_state.proxy_port);
    pthread_mutex_unlock(&g_state.lock);
    send_simple_response(fd, 200, json);
    close(fd);
    return;
  }
  send_simple_response(fd, 404, "{\"error\":\"not found\"}");
  close(fd);
}

static void *control_accept_loop(void *arg) {
  int listen_fd = *(int *)arg;
  for (;;) {
    int client = accept(listen_fd, NULL, NULL);
    if (client < 0) {
      if (errno == EINTR) {
        continue;
      }
      break;
    }
    handle_control_client(client);
  }
  return NULL;
}

int main(int argc, char *argv[]) {
  (void)argc;
  (void)argv;
  SSL_library_init();
  SSL_load_error_strings();
  pthread_mutex_init(&g_state.lock, NULL);
  g_state.proxy_listen_fd = -1;

  int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
  struct sockaddr_in addr;
  memset(&addr, 0, sizeof addr);
  addr.sin_family = AF_INET;
  addr.sin_port = htons(PLIX_CONTROL_PORT);
  inet_pton(AF_INET, PLIX_CONTROL_HOST, &addr.sin_addr);
  bind(listen_fd, (struct sockaddr *)&addr, sizeof addr);
  listen(listen_fd, 8);
  pthread_t control_thread;
  pthread_create(&control_thread, NULL, control_accept_loop, &listen_fd);
  pthread_join(control_thread, NULL);
  return 0;
}