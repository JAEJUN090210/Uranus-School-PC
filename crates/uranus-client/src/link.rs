use crate::Error;
use reqwest::Url;

/// 공지에 적힌 주소가 브라우저로 열어도 되는 웹 주소인지 확인한다. 다른 프로그램을 실행하는 주소는 거절한다.
pub fn web_address(address: &str) -> Result<String, Error> {
    let url = Url::parse(address).map_err(|_| Error::InvalidAddress)?;
    if !matches!(url.scheme(), "http" | "https") || !url.has_host() {
        return Err(Error::InvalidAddress);
    }
    Ok(url.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_only_web_addresses() {
        let opened = web_address("https://example.com/a b?q=\"1\"").unwrap();
        assert_eq!(opened, "https://example.com/a%20b?q=%221%22");
        assert!(web_address("http://example.com").is_ok());
        for address in [
            "file:///C:/Windows/System32/calc.exe",
            "javascript:alert(1)",
            "ms-settings:",
            "C:\\Windows\\notepad.exe",
            "example.com",
            "",
        ] {
            let result = web_address(address);
            assert!(matches!(result, Err(Error::InvalidAddress)), "{address}");
        }
    }
}
