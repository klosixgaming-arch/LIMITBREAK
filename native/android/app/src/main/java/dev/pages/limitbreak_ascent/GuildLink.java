package dev.pages.limitbreak_ascent;

final class GuildLink {
    private GuildLink() {}
    static String destination(String root, String url) {
        String prefix = root + "#guild=";
        if (url != null && url.startsWith(prefix) && url.length() <= prefix.length() + 350
                && url.substring(prefix.length()).matches("[A-Za-z0-9_-]+")) {
            return url;
        }
        return root;
    }
}
