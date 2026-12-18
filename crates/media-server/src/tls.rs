use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock};

use anyhow::Context;
use rcgen::{CertificateParams, KeyPair, SanType};
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use rustls::ServerConfig;
use sha2::{Digest, Sha256};

pub const LAN_CERT_FILE: &str = "lan-cert.pem";
pub const LAN_KEY_FILE: &str = "lan-key.pem";

#[derive(Clone)]
pub struct LanTlsIdentity {
    pub acceptor: Arc<tokio_rustls::TlsAcceptor>,
    /// Lowercase hex SHA-256 of the certificate DER (pinned at pairing).
    pub cert_sha256_hex: String,
}

pub fn lan_tls_paths(dir: &Path) -> (PathBuf, PathBuf) {
    (dir.join(LAN_CERT_FILE), dir.join(LAN_KEY_FILE))
}

pub fn tls_storage_dir(db_path: &Path) -> PathBuf {
    match db_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.to_path_buf(),
        _ => PathBuf::from("."),
    }
}

pub fn cert_sha256_hex(der: &[u8]) -> String {
    let digest = Sha256::digest(der);
    hex::encode(digest)
}

/// Ring's default provider is deprecated in rustls 0.23.48+ (PQ algorithms); keep ring until we migrate.
#[allow(deprecated)]
fn ring_crypto_provider() -> rustls::crypto::CryptoProvider {
    rustls::crypto::ring::default_provider()
}

fn ensure_rustls_provider() {
    static INSTALLED: OnceLock<()> = OnceLock::new();
    INSTALLED.get_or_init(|| {
        ring_crypto_provider()
            .install_default()
            .expect("install rustls ring provider");
    });
}

pub fn load_or_generate_lan_tls(dir: &Path) -> anyhow::Result<LanTlsIdentity> {
    ensure_rustls_provider();
    let (cert_path, key_path) = lan_tls_paths(dir);
    if let (Ok(cert_pem), Ok(key_pem)) = (
        fs::read_to_string(&cert_path),
        fs::read_to_string(&key_path),
    ) {
        return identity_from_pem(&cert_pem, &key_pem);
    }

    fs::create_dir_all(dir).with_context(|| format!("create tls dir {}", dir.display()))?;

    let key_pair = KeyPair::generate().context("generate LAN TLS key")?;
    let mut params =
        CertificateParams::new(vec!["plix.local".into()]).context("LAN TLS certificate params")?;
    params
        .distinguished_name
        .push(rcgen::DnType::OrganizationName, "Plix");
    params
        .subject_alt_names
        .push(SanType::IpAddress(std::net::IpAddr::V4(
            std::net::Ipv4Addr::LOCALHOST,
        )));
    let cert = params.self_signed(&key_pair).context("sign LAN TLS cert")?;
    let cert_pem = cert.pem();
    let key_pem = key_pair.serialize_pem();

    fs::write(&cert_path, &cert_pem).with_context(|| format!("write {}", cert_path.display()))?;
    write_private_key_pem(&key_path, &key_pem)?;

    identity_from_pem(&cert_pem, &key_pem)
}

fn identity_from_pem(cert_pem: &str, key_pem: &str) -> anyhow::Result<LanTlsIdentity> {
    let cert_der = parse_first_cert_der(cert_pem)?;
    let cert_sha256_hex = cert_sha256_hex(&cert_der);
    let key_der = parse_private_key_der(key_pem)?;

    let certs = vec![CertificateDer::from(cert_der.clone())];
    let key = PrivateKeyDer::Pkcs8(key_der.into());

    let rustls_config = ServerConfig::builder_with_provider(ring_crypto_provider().into())
        .with_safe_default_protocol_versions()
        .context("rustls server protocol versions")?
        .with_no_client_auth()
        .with_single_cert(certs, key)
        .context("rustls server config")?;
    let acceptor = Arc::new(tokio_rustls::TlsAcceptor::from(Arc::new(rustls_config)));

    Ok(LanTlsIdentity {
        acceptor,
        cert_sha256_hex,
    })
}

fn parse_first_cert_der(pem: &str) -> anyhow::Result<Vec<u8>> {
    let mut reader = pem.as_bytes();
    let item = rustls_pemfile::read_one(&mut reader)
        .context("read certificate PEM")?
        .ok_or_else(|| anyhow::anyhow!("missing certificate PEM block"))?;
    match item {
        rustls_pemfile::Item::X509Certificate(der) => Ok(der.to_vec()),
        _ => anyhow::bail!("expected X509 certificate in PEM"),
    }
}

fn write_private_key_pem(path: &Path, key_pem: &str) -> anyhow::Result<()> {
    let mut opts = fs::OpenOptions::new();
    opts.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut file = opts
        .open(path)
        .with_context(|| format!("open {}", path.display()))?;
    std::io::Write::write_all(&mut file, key_pem.as_bytes())
        .with_context(|| format!("write {}", path.display()))?;
    Ok(())
}

fn parse_private_key_der(pem: &str) -> anyhow::Result<Vec<u8>> {
    let mut reader = pem.as_bytes();
    while let Some(item) = rustls_pemfile::read_one(&mut reader).context("read key PEM")? {
        match item {
            rustls_pemfile::Item::Pkcs8Key(der) => return Ok(der.secret_pkcs8_der().to_vec()),
            rustls_pemfile::Item::Sec1Key(der) => return Ok(der.secret_sec1_der().to_vec()),
            rustls_pemfile::Item::Crl(_)
            | rustls_pemfile::Item::Csr(_)
            | rustls_pemfile::Item::X509Certificate(_)
            | _ => {}
        }
    }
    anyhow::bail!("missing PKCS#8 or SEC1 private key in PEM")
}

pub fn rustls_client_config_pinned(
    expected_cert_sha256_hex: &str,
) -> anyhow::Result<rustls::ClientConfig> {
    ensure_rustls_provider();
    let expected = expected_cert_sha256_hex.to_ascii_lowercase();
    let verifier = Arc::new(PinnedCertVerifier { expected });
    Ok(
        rustls::ClientConfig::builder_with_provider(ring_crypto_provider().into())
            .with_safe_default_protocol_versions()
            .context("rustls client protocol versions")?
            .dangerous()
            .with_custom_certificate_verifier(verifier)
            .with_no_client_auth(),
    )
}

#[derive(Debug)]
struct PinnedCertVerifier {
    expected: String,
}

impl rustls::client::danger::ServerCertVerifier for PinnedCertVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &rustls::pki_types::ServerName<'_>,
        _ocsp_response: &[u8],
        _now: rustls::pki_types::UnixTime,
    ) -> Result<rustls::client::danger::ServerCertVerified, rustls::Error> {
        let got = cert_sha256_hex(end_entity);
        if got == self.expected {
            Ok(rustls::client::danger::ServerCertVerified::assertion())
        } else {
            Err(rustls::Error::InvalidCertificate(
                rustls::CertificateError::ApplicationVerificationFailure,
            ))
        }
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls12_signature(
            message,
            cert,
            dss,
            &ring_crypto_provider().signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &rustls::DigitallySignedStruct,
    ) -> Result<rustls::client::danger::HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(
            message,
            cert,
            dss,
            &ring_crypto_provider().signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<rustls::SignatureScheme> {
        ring_crypto_provider()
            .signature_verification_algorithms
            .supported_schemes()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ensure_rustls_provider_is_idempotent() {
        super::ensure_rustls_provider();
        super::ensure_rustls_provider();
        assert!(rustls::crypto::CryptoProvider::get_default().is_some());
    }

    #[test]
    fn load_or_generate_writes_pem_and_stable_pin() {
        let dir = tempfile::tempdir().expect("tempdir");
        let a = load_or_generate_lan_tls(dir.path()).expect("generate");
        let b = load_or_generate_lan_tls(dir.path()).expect("reload");
        assert_eq!(a.cert_sha256_hex, b.cert_sha256_hex);
        assert!(dir.path().join(LAN_CERT_FILE).is_file());
        assert!(dir.path().join(LAN_KEY_FILE).is_file());
    }

    #[test]
    fn lan_tls_server_and_pinned_client_configs_build() {
        let dir = tempfile::tempdir().expect("tempdir");
        let tls = load_or_generate_lan_tls(dir.path()).expect("server config");
        rustls_client_config_pinned(&tls.cert_sha256_hex).expect("client config");
    }

    #[cfg(unix)]
    #[test]
    fn lan_key_pem_is_not_world_readable() {
        let dir = tempfile::tempdir().expect("tempdir");
        load_or_generate_lan_tls(dir.path()).expect("generate");
        let key_path = dir.path().join(LAN_KEY_FILE);
        use std::os::unix::fs::PermissionsExt;
        let mode = fs::metadata(&key_path)
            .expect("metadata")
            .permissions()
            .mode();
        assert_eq!(
            mode & 0o077,
            0,
            "lan-key.pem must not be group/world accessible"
        );
    }
}
