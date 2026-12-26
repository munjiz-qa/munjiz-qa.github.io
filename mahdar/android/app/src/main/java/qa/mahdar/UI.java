package qa.mahdar;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Small view toolkit with the Phone Recorder identity. */
public final class UI {
    private UI() {}

    // Palette (switched by setup() for light / dark)
    public static int INK, TEAL, TEAL_SOFT, CORAL, CORAL_SOFT, PAPER, CARD, MUTED, LINE, AMBER_SOFT, AMBER_TEXT, HERO, HERO2, ON_HERO;
    public static boolean dark;
    public static float scale = 1f;
    private static String sig = "";

    static { palette(false); }

    private static void palette(boolean d) {
        dark = d;
        if (!d) {
            INK = 0xFF0E2A2B; TEAL = 0xFF0B6E69; TEAL_SOFT = 0xFFE3F0EE; CORAL = 0xFFF2643D; CORAL_SOFT = 0xFFFDE8E1;
            PAPER = 0xFFF6F3EC; CARD = 0xFFFFFFFF; MUTED = 0xFF66706F; LINE = 0xFFE6E1D6; AMBER_SOFT = 0xFFFFF3D6;
            AMBER_TEXT = 0xFF8A5A00; HERO = 0xFF0E2A2B; HERO2 = 0xFF0B6E69; ON_HERO = 0xFFFFFFFF;
        } else {
            INK = 0xFFE8F1EF; TEAL = 0xFF3FC1B4; TEAL_SOFT = 0xFF173A39; CORAL = 0xFFFF7A55; CORAL_SOFT = 0xFF3D2219;
            PAPER = 0xFF0C1515; CARD = 0xFF142222; MUTED = 0xFF9BAAA8; LINE = 0xFF233635; AMBER_SOFT = 0xFF3A2F14;
            AMBER_TEXT = 0xFFF5C76A; HERO = 0xFF081010; HERO2 = 0xFF0B4F4B; ON_HERO = 0xFFFFFFFF;
        }
    }

    /** Applies the chosen theme (system / light / dark) and text size. Call before super.onCreate(). */
    public static void setup(android.app.Activity a) {
        String mode = Store.get(a, "theme");
        boolean sysDark = (a.getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        boolean d = "dark".equals(mode) || (!"light".equals(mode) && sysDark);
        palette(d);
        scale = "large".equals(Store.get(a, "text_size")) ? 1.15f : 1f;
        sig = signature(a);
        a.setTheme(d ? R.style.MahdarTheme_Dark : R.style.MahdarTheme);
        android.view.Window w = a.getWindow();
        w.setStatusBarColor(HERO);
        w.setNavigationBarColor(d ? CARD : CARD);
        w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(PAPER));
        View decor = w.getDecorView();
        int f = decor.getSystemUiVisibility();
        if (d) f &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR; else f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        decor.setSystemUiVisibility(f);
    }

    /** Theme + language + size; an activity recreates itself when this changes while it is in the background. */
    public static String signature(Context c) {
        return Store.get(c, "theme") + "|" + Store.get(c, "text_size") + "|" + Store.get(c, "ui_lang") + "|" + T.ar();
    }

    public static boolean changed(Context c) { return !sig.equals(signature(c)); }

    public static int dp(Context c, float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()));
    }

    public static GradientDrawable round(int color, float radiusPx) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(radiusPx);
        return g;
    }

    public static LinearLayout col(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    public static LinearLayout row(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(LinearLayout.HORIZONTAL);
        l.setGravity(Gravity.CENTER_VERTICAL);
        return l;
    }

    public static LinearLayout card(Context c) {
        LinearLayout l = col(c);
        GradientDrawable g = round(CARD, dp(c, 18));
        g.setStroke(dp(c, 1), LINE);
        l.setBackground(g);
        int p = dp(c, 16);
        l.setPadding(p, p, p, p);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(0, 0, 0, dp(c, 12));
        l.setLayoutParams(lp);
        l.setElevation(dp(c, 1));
        return l;
    }

    public static TextView text(Context c, String s, float sp, int color, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp * scale);
        t.setTextColor(color);
        t.setLineSpacing(0, 1.2f);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START);
        return t;
    }

    public static TextView title(Context c, String s) {
        TextView t = text(c, s, 17, INK, true);
        t.setPadding(0, 0, 0, dp(c, 8));
        return t;
    }

    public static Button button(Context c, String s, int bg, int fg) {
        Button b = new Button(c);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextColor(fg);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15 * scale);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setStateListAnimator(null);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33000000), round(bg, dp(c, 14)), null));
        b.setMinHeight(dp(c, 48));
        b.setPadding(dp(c, 14), 0, dp(c, 14), 0);
        return b;
    }

    public static Button primary(Context c, String s) { return button(c, s, TEAL, 0xFFFFFFFF); }

    public static Button soft(Context c, String s) { return button(c, s, TEAL_SOFT, TEAL); }

    public static TextView chip(Context c, String s, int bg, int fg) {
        TextView t = text(c, s, 12, fg, true);
        t.setBackground(round(bg, dp(c, 10)));
        t.setPadding(dp(c, 8), dp(c, 3), dp(c, 8), dp(c, 3));
        return t;
    }

    public static EditText input(Context c, String hint, String value, boolean secret) {
        EditText e = new EditText(c);
        e.setHint(hint);
        e.setText(value);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15 * scale);
        e.setTextColor(INK);
        e.setHintTextColor(MUTED);
        e.setSingleLine(true);
        e.setInputType(secret ? InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD
                : InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        GradientDrawable g = round(dark ? 0xFF0F1B1B : PAPER, dp(c, 12));
        g.setStroke(dp(c, 1), LINE);
        e.setBackground(g);
        e.setPadding(dp(c, 12), dp(c, 10), dp(c, 12), dp(c, 10));
        e.setTextDirection(View.TEXT_DIRECTION_LTR);
        return e;
    }

    public static LinearLayout.LayoutParams match() {
        return new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
    }

    public static LinearLayout.LayoutParams weight(float w) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, w);
        return lp;
    }

    public static View gap(Context c, int dp) {
        View v = new View(c);
        v.setLayoutParams(new LinearLayout.LayoutParams(dp(c, dp), dp(c, dp)));
        return v;
    }

    public static LinearLayout.LayoutParams margins(Context c, int s, int t, int e, int b) {
        LinearLayout.LayoutParams lp = match();
        lp.setMarginStart(dp(c, s));
        lp.topMargin = dp(c, t);
        lp.setMarginEnd(dp(c, e));
        lp.bottomMargin = dp(c, b);
        return lp;
    }


    /** Round icon button (emoji / symbol glyph) with an accessible description. */
    public static TextView icon(Context c, String glyph, String desc, int bg, int fg) {
        TextView t = new TextView(c);
        t.setText(glyph);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        t.setTextColor(fg);
        t.setGravity(Gravity.CENTER);
        t.setContentDescription(desc);
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setColor(bg);
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), g, null));
        t.setClickable(true);
        t.setFocusable(true);
        int s = dp(c, 42);
        t.setLayoutParams(new LinearLayout.LayoutParams(s, s));
        return t;
    }

    /** Gradient background, start to end. */
    public static GradientDrawable gradient(Context c, int from, int to, float radiusDp) {
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{from, to});
        g.setCornerRadius(dp(c, radiusDp));
        return g;
    }

    /** Tappable pill; selected pills are filled. */
    public static TextView pill(Context c, String s, boolean selected) {
        TextView t = text(c, s, 13.5f, selected ? 0xFFFFFFFF : INK, true);
        GradientDrawable g = round(selected ? TEAL : CARD, dp(c, 20));
        if (!selected) g.setStroke(dp(c, 1), LINE);
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22000000), g, null));
        t.setPadding(dp(c, 14), dp(c, 8), dp(c, 14), dp(c, 8));
        t.setGravity(Gravity.CENTER);
        t.setClickable(true);
        t.setFocusable(true);
        return t;
    }

    /** Clickable surface with ripple. */
    public static void tappable(View v, int bg, float radiusPx) {
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22000000), round(bg, radiusPx), null));
        v.setClickable(true);
        v.setFocusable(true);
    }

    /** Level bar 0..1 */
    public static View bar(Context c, float level, int color) {
        LinearLayout track = row(c);
        track.setBackground(round(LINE, dp(c, 4)));
        View fill = new View(c);
        fill.setBackground(round(color, dp(c, 4)));
        track.addView(fill, new LinearLayout.LayoutParams(0, dp(c, 8), Math.max(0.001f, level)));
        View rest = new View(c);
        track.addView(rest, new LinearLayout.LayoutParams(0, dp(c, 8), Math.max(0.001f, 1 - level)));
        return track;
    }
}
