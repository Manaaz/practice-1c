package ru.practice1c.trainer;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public final class OriginalActivity extends Activity {
    private static final String ROOT = MainActivity.ORIGIN + "/";
    private static final int CREAM = 0xfff5f4ee;
    private static final int INK = 0xff142f29;
    private static final String PAGE_PATH = "original/";
    private static final String IMAGE_PATH = "original-page/";
    private WebView viewer;
    private TextView title;
    private Button previous;
    private Button next;
    private File source;
    private int page;
    private int pages;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        var layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(CREAM);
        setContentView(layout);
        var toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(6), 0, dp(6), 0);
        layout.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(58)));
        toolbar.addView(action("Закрыть", "Закрыть оригинал", this::finish));
        title = new TextView(this);
        title.setGravity(Gravity.CENTER);
        title.setTextColor(INK);
        title.setTextSize(15);
        title.setAccessibilityLiveRegion(TextView.ACCESSIBILITY_LIVE_REGION_POLITE);
        toolbar.addView(title, new LinearLayout.LayoutParams(0, -1, 1));
        previous = action("‹", "Предыдущая страница", () -> show(page - 1));
        next = action("›", "Следующая страница", () -> show(page + 1));
        toolbar.addView(previous, new LinearLayout.LayoutParams(dp(42), dp(48)));
        toolbar.addView(next, new LinearLayout.LayoutParams(dp(42), dp(48)));

        try {
            source = copySource();
            try (var renderer = new PdfRenderer(ParcelFileDescriptor.open(source, ParcelFileDescriptor.MODE_READ_ONLY))) {
                pages = renderer.getPageCount();
            }
        } catch (IOException | RuntimeException exception) {
            title.setText("Оригинал");
            previous.setEnabled(false);
            next.setEnabled(false);
            var error = new TextView(this);
            error.setText("Не удалось открыть оригинал.");
            error.setPadding(dp(16), dp(16), 0, 0);
            layout.addView(error);
            return;
        }

        viewer = new WebView(this);
        viewer.setBackgroundColor(CREAM);
        MainActivity.harden(viewer);
        var settings = viewer.getSettings();
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        viewer.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String file = MainActivity.fileName(request.getUrl());
                boolean image = file.startsWith(IMAGE_PATH);
                String prefix = image ? IMAGE_PATH : PAGE_PATH;
                if (file.startsWith(prefix)) {
                    try {
                        int number = Integer.parseInt(file.substring(prefix.length()));
                        if (number >= 1 && number <= pages) return image ? renderPage(number) : renderHtml(number);
                    } catch (IOException | RuntimeException ignored) { }
                }
                return MainActivity.missing();
            }
        });
        layout.addView(viewer, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        show(saved == null ? getIntent().getIntExtra("page", 1) : saved.getInt("page", 1));
    }

    private Button action(String text, String description, Runnable runnable) {
        var control = new Button(this, null, android.R.attr.borderlessButtonStyle);
        control.setText(text);
        control.setContentDescription(description);
        control.setAllCaps(false);
        control.setTextColor(INK);
        control.setMinWidth(0);
        control.setMinimumWidth(0);
        control.setPadding(dp(8), 0, dp(8), 0);
        control.setOnClickListener(view -> runnable.run());
        return control;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private File copySource() throws IOException {
        var cached = File.createTempFile("original-", ".document", getCacheDir());
        try (InputStream input = BundledContent.open(MainActivity.SOURCE);
             FileOutputStream output = new FileOutputStream(cached)) {
            byte[] buffer = new byte[16384];
            for (int count; (count = input.read(buffer)) != -1;) output.write(buffer, 0, count);
            return cached;
        } catch (IOException error) {
            cached.delete();
            throw error;
        }
    }

    private void show(int requested) {
        page = Math.max(1, Math.min(pages, requested));
        title.setText("Оригинал · " + page + " / " + pages);
        previous.setEnabled(page > 1);
        next.setEnabled(page < pages);
        viewer.loadUrl(ROOT + PAGE_PATH + page);
    }

    private WebResourceResponse renderHtml(int number) {
        String html = "<!doctype html><html lang='ru'><head><meta charset='utf-8'>"
            + "<meta name='viewport' content='width=device-width, initial-scale=1, maximum-scale=4'>"
            + "<style>body{margin:0;background:#f5f4ee}img{width:100%;height:auto;display:block}</style></head>"
            + "<body><img alt='Страница " + number + "' src='/" + IMAGE_PATH + number + "'></body></html>";
        return new WebResourceResponse("text/html", "UTF-8", new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
    }

    private WebResourceResponse renderPage(int number) throws IOException {
        try (var renderer = new PdfRenderer(ParcelFileDescriptor.open(source, ParcelFileDescriptor.MODE_READ_ONLY));
             var pdfPage = renderer.openPage(number - 1)) {
            int width = 1450;
            int height = Math.round(width * (float) pdfPage.getHeight() / pdfPage.getWidth());
            Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            try {
                bitmap.eraseColor(Color.WHITE);
                pdfPage.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                var output = new ByteArrayOutputStream();
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, output);
                return new WebResourceResponse("image/png", null, new ByteArrayInputStream(output.toByteArray()));
            } finally { bitmap.recycle(); }
        }
    }

    @Override protected void onSaveInstanceState(Bundle saved) {
        saved.putInt("page", page);
        super.onSaveInstanceState(saved);
    }

    @Override protected void onDestroy() {
        if (viewer != null) viewer.destroy();
        if (source != null) source.delete();
        super.onDestroy();
    }
}
