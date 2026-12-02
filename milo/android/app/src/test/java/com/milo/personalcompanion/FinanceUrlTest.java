package com.milo.personalcompanion;
import static org.junit.Assert.*;
import org.junit.Test;
public class FinanceUrlTest {
  @Test public void acceptsOnlyExactHttpsOrigins() {
    assertEquals("https://finance.example.com", FinanceUrl.server("https://FINANCE.example.com:443/"));
    assertTrue(FinanceUrl.trusted("https://finance.example.com/accounts?filter=all", "https://finance.example.com"));
    for(String url : new String[]{"http://finance.example.com", "https://finance.example.com.attacker.test", "https://attacker.test@finance.example.com", "https://finance.example.com:8443", "file:///finance.example.com", "javascript:alert(1)", "https://finance.example.com\\@attacker.test"})
      assertFalse(url, FinanceUrl.trusted(url,"https://finance.example.com"));
  }
  @Test public void rejectsInjectedDestinationsAndCredentialBearingConfiguration() {
    assertEquals("https://finance.example.com/portfolio", FinanceUrl.destination("https://finance.example.com", "/portfolio"));
    for(String path : new String[]{"//attacker.test", "/\\attacker.test", "/%2f%2fattacker.test", "/accounts?token=secret", "https://attacker.test", "/../"}) {
      assertThrows(IllegalArgumentException.class, () -> FinanceUrl.destination("https://finance.example.com", path));
    }
    for(String url : new String[]{"http://finance.example.com", "https://user:pass@finance.example.com", "https://finance.example.com?token=secret", "https://finance.example.com/accounts", "https://finance.example.com/#token"})
      assertThrows(IllegalArgumentException.class, () -> FinanceUrl.server(url));
  }
}
