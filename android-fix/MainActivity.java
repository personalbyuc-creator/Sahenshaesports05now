// android/app/src/main/java/<your/package>/MainActivity.java
// Replace ONLY if yours is the empty default. Keep your own package line.
package YOUR.APP.ID;

import android.graphics.Color;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Native window + WebView never show white while the keyboard resizes
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#0a0f12"));
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(Color.parseColor("#0a0f12"));
        }
    }
}
