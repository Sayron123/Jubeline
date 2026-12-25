package com.sayron123.jubeline;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * What the shortcuts under the app's icon open (res/xml/shortcuts.xml). It shows nothing: it brings the app forward as
 * its icon does, with the place that was asked for, and is gone.
 *
 * Android always starts such a shortcut with FLAG_ACTIVITY_CLEAR_TASK. Opening MainActivity directly would end the
 * running app, and the song with it. This activity has a task of its own, so only that one is cleared.
 */
public class JumpActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        startActivity(
            new Intent(this, MainActivity.class)
                .setAction(Intent.ACTION_MAIN)
                .addCategory(Intent.CATEGORY_LAUNCHER)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra(JumpPlugin.OPEN, getIntent().getStringExtra(JumpPlugin.OPEN))
        );
        finish();
    }
}
