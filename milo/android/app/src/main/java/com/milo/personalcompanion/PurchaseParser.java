package com.milo.personalcompanion;

import java.math.BigDecimal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class PurchaseParser {
  private static final Pattern PURCHASE = Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:purchase|purchased|spent|شراء)(?![\\p{L}\\p{N}])");
  private static final Pattern EXCLUDE = Pattern.compile(
      "(?iu)otp|one.time|verification|code|declin|refund|revers|cancel|failed|attempt|pending|authoriz|unsuccessful|insufficient|not (?:approved|completed|processed|successful)|cashback|offer|لم تتم|لم يتم|رمز|رفض|مرتجع|استرداد|إلغاء|فشل|رصيد غير كاف");
  private static final String NUMBER = "(?<![0-9.,-])((?:[0-9]{1,3}(?:,[0-9]{3}){1,2}|[0-9]{1,10})(?:\\.[0-9]{1,2})?)(?![0-9]|[.,][0-9])";
  private static final String CURRENCY = "(SAR|USD|EUR|GBP|AED|ريال)";
  private static final Pattern MONEY = Pattern.compile("(?iu)(?<![A-Z])"+CURRENCY+"\\s*"+NUMBER+"|"+NUMBER+"\\s*"+CURRENCY+"(?![A-Z])");
  private static final Pattern BALANCE = Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:balance|available credit|الرصيد|رصيد)(?![\\p{L}\\p{N}])");
  final String amount;
  final String currency;

  private PurchaseParser(String amount, String currency) {
    this.amount = amount.replace(",", "");
    this.currency = currency.equals("ريال") ? "SAR" : currency.toUpperCase(java.util.Locale.ROOT);
  }

  static PurchaseParser parse(String body, String lastFour) {
    if (body == null || body.length() > 4000 || !lastFour.matches("[0-9]{4}")) return null;
    StringBuilder normalized = new StringBuilder(body.length());
    for (char ch : body.toCharArray()) {
      int digit = Character.digit(ch, 10);
      normalized.append(digit >= 0 ? (char) ('0' + digit) : ch == '٫' ? '.' : ch == '٬' ? ',' : ch);
    }
    body = normalized.toString();
    if (!PURCHASE.matcher(body).find() || EXCLUDE.matcher(body).find()) return null;
    // Match a masked or explicitly labelled card, never an amount or reference number.
    Pattern card = Pattern.compile("(?iu)(?:[x*•]{2,}\\s*|(?:ending(?: in)?|card|بطاقة)[: #*]*?)"+lastFour+"(?![0-9])");
    if (!card.matcher(body).find()) return null;
    // Many banks append the available balance after the purchase details.
    Matcher balance = BALANCE.matcher(body);
    String purchaseDetails = balance.find() ? body.substring(0, balance.start()) : body;
    Matcher m = MONEY.matcher(purchaseDetails);
    if (!m.find()) return null;
    PurchaseParser purchase = m.group(1) != null ? new PurchaseParser(m.group(2),m.group(1)) : new PurchaseParser(m.group(3),m.group(4));
    if (m.find() || new BigDecimal(purchase.amount).signum() <= 0) return null;
    return purchase;
  }
}
