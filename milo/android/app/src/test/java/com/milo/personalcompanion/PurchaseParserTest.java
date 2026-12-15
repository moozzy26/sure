package com.milo.personalcompanion;

import static org.junit.Assert.*;
import org.junit.Test;

public class PurchaseParserTest {
  @Test public void readsTransactionAmountBeforeBalance() {
    PurchaseParser event = PurchaseParser.parse("Purchase SAR 1,250.75 on card **1234. Available balance SAR 5000", "1234");
    assertEquals("1250.75", event.amount);
    assertEquals("SAR", event.currency);
  }

  @Test public void readsArabicPurchaseWithArabicDigits() {
    PurchaseParser event = PurchaseParser.parse("شراء ببطاقة **١٢٣٤ بمبلغ ٤٨٫٥٠ ريال", "1234");
    assertEquals("48.50", event.amount);
    assertEquals("SAR", event.currency);
  }

  @Test public void identifiesCanadianTransfersAndDebitPurchases() {
    assertEquals("interac_in", PurchaseParser.parse("Interac e-Transfer: $75.00 was deposited into your account.", "interac").kind);
    assertEquals("interac_out", PurchaseParser.parse("Interac e-Transfer: You successfully sent $15.00 to Sam.", "interac").kind);
    assertNull(PurchaseParser.parse("Interac e-Transfer: You received $50. Click to accept.", "interac"));
    assertNull(PurchaseParser.parse("Interac e-Transfer: You received $20", "interac"));
    assertNull(PurchaseParser.parse("Interac e-Transfer: USD $20 deposited into your account", "interac"));
    assertNull(PurchaseParser.parse("Interac e-Transfer: You sent $20", "interac"));
    assertNull(PurchaseParser.parse("Interac e-Transfer request for $50.00", "interac"));
    assertEquals("CAD", PurchaseParser.parse("Interac debit purchase CAD $32.07 card **1234", "1234").currency);
  }

  @Test public void skipsAmbiguousOrUnsuccessfulAlerts() {
    String[] ignored = {
      "Purchase USD 12 / EUR 11 card **1234", "Refund of purchase SAR 12 card **1234",
      "Purchase SAR 10 card **1234 was not completed", "OTP for purchase SAR 10 card **1234",
      "Purchase SAR 18 card **9999", "Purchase card **1234. Balance SAR 5500",
      "Purchase on card **1234 for SAR -5", "Purchase on card **1234 for SAR 1,25"
    };
    for (String alert : ignored) assertNull(alert, PurchaseParser.parse(alert, "1234"));
  }
}
