package com.milo.personalcompanion;

import java.math.BigDecimal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class PurchaseParser {
  private static final Pattern PURCHASE = Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:purchase|purchased|spent|debited|paid at|paid to|pos payment|debit card payment|شراء|تم الخصم|تم خصم|دفع نقاط البيع)(?![\\p{L}\\p{N}])");
  private static final Pattern CASH = Pattern.compile(
      "(?iu)(?<![\\p{L}\\p{N}])(?:cash withdrawal|atm (?:cash )?(?:withdrawal|withdrawn)|withdrawn (?:at|from) (?:an? )?atm|سحب نقدي|سحب (?:من )?(?:ال)?صراف(?: آلي)?)(?![\\p{L}\\p{N}])");
  private static final Pattern UNSAFE_CASH = Pattern.compile(
      "(?iu)limit|fee|charge|requested|withdrawal request|available for|withdrawal of up to|maximum|daily|purchase|رسوم|طلب|متاح للسحب|الحد|شراء");
  private static final Pattern MERCHANT = Pattern.compile(
      "(?imu)(?:^|[\\s,;])(?:merchant(?: name)?|store(?: name)?|at|لدى|عند|اسم التاجر|التاجر|المتجر)(?:[ \\t]*[:：-][ \\t]*|[ \\t]+)([^\\r\\n,;|]{2,80})");
  private static final Pattern EXCLUDE = Pattern.compile(
      "(?iu)otp|one.time|passcode|password|pin\\b|\\bnot\\b|never|will be|scheduled|payment due|\\bif you spend|request for|would be|could be|minimum spend|حد ائتماني|لم يخصم|سيتم خصم|قيد الانتظار|مرفوض|كلمة المرور|verification|code|declin|refund|revers|cancel|failed|attempt|pending|authoriz|unsuccessful|insufficient|not (?:approved|completed|processed|successful)|cashback|offer|لم تتم|لم يتم|رمز|رفض|مرتجع|استرداد|إلغاء|فشل|رصيد غير كاف");
  private static final String NUMBER = "(?<![0-9.,-])((?:[0-9]{1,3}(?:,[0-9]{3}){1,2}|[0-9]{1,10})(?:\\.[0-9]{1,2})?)(?![0-9]|[.,][0-9])";
  private static final String CURRENCY = "(SAR|CAD|USD|EUR|GBP|AED|ريال)";
  private static final Pattern MONEY = Pattern.compile("(?iu)(?<![A-Z])"+CURRENCY+"\\s*"+NUMBER+"|"+NUMBER+"\\s*"+CURRENCY+"(?![A-Z])");
  private static final Pattern BALANCE = Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])(?:balance|available credit|الرصيد|رصيد)(?![\\p{L}\\p{N}])");
  private static final Pattern INTERAC = Pattern.compile("(?iu)interac[ -]+e[ -]?transfer");
  private static final Pattern DEPOSIT = Pattern.compile("(?iu)auto[ -]?deposited (?:to|into) your|deposited (?:to|into) your");
  private static final Pattern SENT = Pattern.compile("(?iu)you (?:have )?successfully sent|your (?:interac )?e[ -]?transfer .{0,120}was (?:successfully )?deposited (?:to|into) (?!your)");
  final String merchant;
  final String kind;
  final String amount;
  final String currency;

  private PurchaseParser(String amount, String currency, String kind, String merchant) {
    this.merchant = merchant;
    this.kind = kind;
    this.amount = amount.replace(",", "");
    this.currency = currency.equals("ريال") ? "SAR" : currency.toUpperCase(java.util.Locale.ROOT);
  }

  static PurchaseParser parse(String body, String lastFour) {
    if (body == null || body.length() > 4000 || !lastFour.matches("[0-9]{4}|interac")) return null;
    StringBuilder normalized = new StringBuilder(body.length());
    for (char ch : body.toCharArray()) {
      int digit = Character.digit(ch, 10);
      normalized.append(digit >= 0 ? (char) ('0' + digit) : ch == '٫' ? '.' : ch == '٬' ? ',' : ch);
    }
    body = normalized.toString().replaceAll("[\\u200e\\u200f\\u061c]", "")
        .replaceAll("(?iu)ريال سعودي|ر\\.س\\.?", "SAR");
    if (EXCLUDE.matcher(body).find()) return null;
    if (lastFour.equals("interac")) {
      if (!INTERAC.matcher(body).find() || body.matches("(?is).*(?:USD|GBP|EUR|SAR|AED|request|accept|click|https?:|claim|expires|not |could not|waiting|sent you|deposit now|will be).*")) return null;
      boolean incoming = DEPOSIT.matcher(body).find();
      boolean outgoing = SENT.matcher(body).find();
      if (incoming == outgoing) return null;
      return amount(body.replaceAll("(?i)CAD *[$]", "CAD ").replace("$", "CAD "), incoming ? "interac_in" : "interac_out");
    }
    boolean cash = CASH.matcher(body).find();
    if (cash ? UNSAFE_CASH.matcher(body).find() : !PURCHASE.matcher(body).find()) return null;
    if (body.matches("(?isu).*(?:refund|reimbursement|حوالة|تم إيداع|تم ايداع).*")) return null;
    if (!cash && body.matches("(?isu).*(?:withdraw|سحب).*")) return null;
    String merchant = cash ? null : merchantName(body);
    // Match a masked or explicitly labelled card, never an amount or reference number.
    Pattern card = Pattern.compile("(?iu)(?:[x*•]{2,}\\s*|(?<![\\p{L}\\p{N}])(?:ending(?: in| with)?|card|mada|بطاقة|مدى|المنتهية بـ?)[:\\s#*•-]*|(?<![\\p{L}\\p{N}])\\*)"+lastFour+"(?![0-9])");
    if (!card.matcher(body).find()) return null;
    if (Pattern.compile("(?iu)(?:[x*•]{2,}|(?:card|بطاقة|مدى)[: #*•-]*)\\s*(?!" + lastFour + ")[0-9]{4}(?![0-9])").matcher(body).find()) return null;
    // Remove card digits before looking for an amount, e.g. "••1234 SAR 48.50".
    body = card.matcher(body).replaceAll(" ");
    if (body.toLowerCase(java.util.Locale.ROOT).contains("interac") && !body.matches("(?is).*(?:CAD|USD|GBP|EUR|SAR|AED).*")) {
      body = body.replace("$", "CAD ");
    }
    return amount(body.replaceAll("(?i)CAD *[$]", "CAD ").replaceAll("(?i)[$]([0-9.,]+) CAD", "$1 CAD"), cash ? "withdrawal" : "purchase", merchant);
  }

  private static String merchantName(String text) {
    Matcher match = MERCHANT.matcher(text);
    if (!match.find()) return null;
    String name = match.group(1).split("(?iu)\\s+(?:using|on|with|card|amount|date|balance|via|بمبلغ|في|بتاريخ|بطاقة|الرصيد|الوقت|عبر)\\b", 2)[0].trim();
    if (!name.matches("[\\p{L}\\p{M}\\p{N} .&'’()-]{2,64}") || !name.matches(".*\\p{L}.*")
        || name.matches("(?iu).*(?:\\p{N}{4}|\\b(?:SAR|USD|CAD|card|balance|account|from|date|reference|IBAN)\\b|رمز|حساب|بطاقة|رصيد|ريال|www\\.).*")) return null;
    return name;
  }

  private static PurchaseParser amount(String body, String kind) {
    return amount(body, kind, null);
  }

  private static PurchaseParser amount(String body, String kind, String merchant) {
    // Many banks append the available balance after the purchase details.
    Matcher balance = BALANCE.matcher(body);
    String purchaseDetails = balance.find() ? body.substring(0, balance.start()) : body;
    Matcher m = MONEY.matcher(purchaseDetails);
    if (!m.find()) return null;
    PurchaseParser purchase = m.group(1) != null ? new PurchaseParser(m.group(2),m.group(1),kind,merchant) : new PurchaseParser(m.group(3),m.group(4),kind,merchant);
    if (m.find() || new BigDecimal(purchase.amount).signum() <= 0) return null;
    return purchase;
  }
}
