package com.milo.personalcompanion;

import java.net.URI;

/** URL policy shared by navigation, exports and the trusted-page message channel. */
final class FinanceUrl {
  static String origin(String value) {
    try {
      URI uri = new URI(value);
      if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getRawUserInfo() != null)
        throw new IllegalArgumentException();
      int port = uri.getPort();
      return "https://" + uri.getHost().toLowerCase(java.util.Locale.ROOT) + (port == -1 || port == 443 ? "" : ":" + port);
    } catch (Exception error) { throw new IllegalArgumentException("Finance requires a valid HTTPS address without credentials."); }
  }

  static String server(String value) {
    String origin = origin(value);
    URI uri = URI.create(value);
    if (uri.getRawQuery() != null || uri.getRawFragment() != null || !(uri.getRawPath().isEmpty() || uri.getRawPath().equals("/")))
      throw new IllegalArgumentException("Use the finance server address without a path or query.");
    return origin;
  }

  static boolean trusted(String url, String server) {
    try { return origin(url).equals(server); } catch (IllegalArgumentException error) { return false; }
  }

  static String destination(String server, String path) {
    if (path == null || !path.matches("/(?:[a-z]+(?:/[a-z]+)?)?")) throw new IllegalArgumentException("Invalid finance section.");
    return server(server) + path;
  }
}
