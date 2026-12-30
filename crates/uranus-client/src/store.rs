/// 갱신 토큰을 앱이 꺼진 뒤에도 보관하는 곳. 저장에 실패해도 앱은 쓸 수 있고, 다시 켰을 때 로그인하면 된다.
pub trait TokenStore: Send + Sync {
    fn load(&self) -> Option<String>;
    fn save(&self, refresh_token: &str);
    fn clear(&self);
}

/// Windows 자격 증명 관리자. 다른 컴퓨터와 동기화하지 않는다.
#[cfg(windows)]
pub struct CredentialStore(keyring_core::Entry);

#[cfg(windows)]
impl CredentialStore {
    pub fn new(service: &str) -> keyring_core::Result<Self> {
        let store: std::sync::Arc<keyring_core::CredentialStore> =
            windows_native_keyring_store::Store::new()?;
        let modifiers = std::collections::HashMap::from([("persistence", "Local")]);
        keyring_core::Entry::new_in_store_with_modifiers(
            &store,
            service,
            "refresh-token",
            &modifiers,
        )
        .map(Self)
    }
}

#[cfg(windows)]
impl TokenStore for CredentialStore {
    fn load(&self) -> Option<String> {
        self.0.get_password().ok()
    }

    fn save(&self, refresh_token: &str) {
        if self.0.set_password(refresh_token).is_err() {
            // 이미 사용한 토큰이 남으면 다음에 켤 때 서버가 유출로 판단하므로 지운다.
            self.clear();
        }
    }

    fn clear(&self) {
        let _ = self.0.delete_credential();
    }
}
