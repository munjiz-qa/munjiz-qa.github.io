package qa.mahdar;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Quick Settings tile: one tap to start a screen recording, another to finish it. */
public class RecordTile extends TileService {
    @Override
    public void onStartListening() {
        T.init(this);
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(RecorderService.running ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE);
        t.setLabel(RecorderService.running ? T.s("إنهاء التسجيل", "Finish recording") : T.s("بدء التسجيل", "Start recording"));
        t.updateTile();
    }

    @Override
    public void onClick() {
        if (RecorderService.running) {
            startService(new Intent(this, RecorderService.class).setAction(RecorderService.ACTION_STOP));
            onStartListening();
            return;
        }
        Intent i = new Intent(this, MainActivity.class).putExtra("quick", "screen").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 3, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        } else {
            //noinspection deprecation
            startActivityAndCollapse(i);
        }
    }
}
