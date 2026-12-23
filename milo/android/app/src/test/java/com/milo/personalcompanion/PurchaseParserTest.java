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

  @Test public void debitAlertsAndMadaPurchases() {
    assertEquals("48.50", PurchaseParser.parse("SAR 48.50 debited from card ending in 1234 at Market", "1234").amount);
    assertEquals("48.50", PurchaseParser.parse("شراء نقاط بيع\nبطاقة:مدى *١٢٣٤\nبمبلغ:٤٨٫٥٠ ر.س\nالرصيد ٩٠٠ ريال", "1234").amount);
    assertEquals("48.50", PurchaseParser.parse("Debit card payment\nCard ••1234 SAR 48.50", "1234").amount);
    assertEquals("48.50", PurchaseParser.parse("POS payment SAR 48.50 with mada *1234", "1234").amount);
    assertNull(PurchaseParser.parse("SAR 55 will be debited from card **1234", "1234"));
    assertNull(PurchaseParser.parse("Card **1234 was not debited SAR 55", "1234"));
    assertEquals("withdrawal", PurchaseParser.parse("SAR 55 debited from card **1234 cash withdrawal", "1234").kind);
    assertNull(PurchaseParser.parse("شراء بطاقة *1234 بمبلغ 55 ريال رمز التحقق", "1234"));
    assertNull(PurchaseParser.parse("Debit card payment SAR 55 card **1234 or **5678", "1234"));
    assertNull(PurchaseParser.parse("POS payment SAR 55 reference 1234", "1234"));
    assertNull(PurchaseParser.parse("Payment due on card **1234 SAR 55", "1234"));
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

  @Test public void separatesMerchantFromPurchaseDetails() {
    PurchaseParser result = PurchaseParser.parse("Purchase amount: SAR 28.50\nMerchant Name: Green Market\nCard: **1234\nBalance SAR 900", "1234");
    assertEquals("28.50", result.amount);
    assertEquals("Green Market", result.merchant);
    assertEquals("Market", PurchaseParser.parse("Purchase SAR 48.50 at Market using card **1234", "1234").merchant);
    assertEquals("متجر الأمل", PurchaseParser.parse("شراء\nبطاقة:مدى *١٢٣٤\nبمبلغ:٤٨٫٥٠ ر.س\nلدى:متجر الأمل", "1234").merchant);
    assertNull(PurchaseParser.parse("Purchase amount: SAR 25 Merchant: Card 12345678\nCard **1234", "1234").merchant);
    assertNull(PurchaseParser.parse("OTP for purchase SAR 20 at Market card **1234", "1234"));
  }

  @Test public void onlyConfirmedCashWithdrawalsWithOneAmountAndMatchingCard() {
    PurchaseParser atm = PurchaseParser.parse("ATM withdrawal SAR 200.00 card **1234 balance SAR 450", "1234");
    assertEquals("withdrawal", atm.kind);
    assertEquals("200.00", atm.amount);
    assertNull(atm.merchant);
    assertEquals("withdrawal", PurchaseParser.parse("سحب نقدي\nبطاقة:مدى *١٢٣٤\nبمبلغ:٢٠٠ ريال", "1234").kind);
    for (String text : new String[]{"Cash withdrawal limit SAR 200", "Declined ATM withdrawal SAR 200",
        "Cash withdrawal SAR 200 Fee SAR 5", "ATM withdrawal request SAR 200", "سحب نقدي مرفوض 200 ريال",
        "Cash withdrawal reversed SAR 200", "ATM withdrawal SAR 200 OTP 123456", "Purchase SAR 10 cash withdrawal"}) {
      assertNull(text, PurchaseParser.parse(text + " card **1234", "1234"));
    }
    assertNull(PurchaseParser.parse("ATM withdrawal SAR 200 card **5678", "1234"));
  }
}
