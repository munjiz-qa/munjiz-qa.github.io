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

    public static final int INK = 0xFF0E2A2B;
    public static final int TEAL = 0xFF0B6E69;
    public static final int TEAL_SOFT = 0xFFE3F0EE;
    public static final int CORAL = 0xFFF2643D;
    public static final int CORAL_SOFT = 0xFFFDE8E1;
    public static final int PAPER = 0xFFF6F3EC;
    public static final int CARD = 0xFFFFFFFF;
    public static final int MUTED = 0xFF66706F;
    public static final int LINE = 0xFFE6E1D6;
    public static final int AMBER_SOFT = 0xFFFFF3D6;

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
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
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
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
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
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        e.setSingleLine(true);
        e.setInputType(secret ? InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD
                : InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        GradientDrawable g = round(PAPER, dp(c, 12));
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
