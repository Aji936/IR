package com.kepi.inspectionrecord;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

@CapacitorPlugin(name = "NativeFileOpener")
public class NativeFileOpenerPlugin extends Plugin {

    @PluginMethod
    public void saveAndOpen(PluginCall call) {
        String base64 = call.getString("base64");
        String rawFilename = call.getString("filename", "Inspection-Record.pdf");
        String mimeType = call.getString("mimeType", "application/octet-stream");

        if (base64 == null || base64.isEmpty()) {
            call.reject("Data file kosong (base64 tidak ditemukan).");
            return;
        }

        String safeFilename = rawFilename.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeFilename.isEmpty()) {
            safeFilename = "Inspection-Record-Export";
        }

        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            Context context = getContext();

            // 1. Write shareable file inside cache/exports for FileProvider
            File exportDir = new File(context.getCacheDir(), "exports");
            if (!exportDir.exists()) {
                exportDir.mkdirs();
            }
            File cacheFile = new File(exportDir, safeFilename);
            try (FileOutputStream fos = new FileOutputStream(cacheFile)) {
                fos.write(bytes);
                fos.flush();
            }

            // 2. Also save a permanent copy into Android Downloads folder
            boolean savedToDownloads = saveCopyToDownloads(context, bytes, safeFilename, mimeType);

            // 3. Build FileProvider content:// URI with read permission
            Uri contentUri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                cacheFile
            );

            // 4. Open directly via ACTION_VIEW chooser (Excel/WPS/Sheets or PDF Viewer)
            boolean openedViaShareFallback = false;
            try {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                viewIntent.setDataAndType(contentUri, mimeType);
                viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                viewIntent.setClipData(ClipData.newRawUri(safeFilename, contentUri));

                Intent chooser = Intent.createChooser(viewIntent, "Buka " + safeFilename);
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(chooser);
            } catch (ActivityNotFoundException noViewer) {
                openedViaShareFallback = true;
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(mimeType);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.putExtra(Intent.EXTRA_TITLE, safeFilename);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                shareIntent.setClipData(ClipData.newRawUri(safeFilename, contentUri));

                Intent chooser = Intent.createChooser(shareIntent, "Buka / Bagikan " + safeFilename);
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(chooser);
            }

            JSObject ret = new JSObject();
            ret.put("opened", true);
            ret.put("savedToDownloads", savedToDownloads);
            ret.put("usedShareFallback", openedViaShareFallback);
            ret.put("filename", safeFilename);
            ret.put("path", cacheFile.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Gagal menyimpan/membuka file: " + ex.getMessage(), ex);
        }
    }

    private boolean saveCopyToDownloads(Context context, byte[] bytes, String filename, String mimeType) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = context.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/InspectionRecord");
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (itemUri == null) return false;

                try (OutputStream out = resolver.openOutputStream(itemUri)) {
                    if (out == null) return false;
                    out.write(bytes);
                    out.flush();
                }

                ContentValues doneValues = new ContentValues();
                doneValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(itemUri, doneValues, null, null);
                return true;
            } else {
                File dlDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if (dlDir != null && (dlDir.exists() || dlDir.mkdirs())) {
                    File outFile = new File(dlDir, filename);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    return true;
                }
            }
        } catch (Exception ignored) {
            // Non-fatal: cache file + FileProvider still opens properly
        }
        return false;
    }
}
