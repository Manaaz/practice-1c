package ru.practice1c.trainer;

import android.util.Base64;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class BundledContent {
    private static Map<String, byte[]> files;

    private BundledContent() { }

    static synchronized InputStream open(String name) throws IOException {
        if (files == null) files = unpack();
        byte[] file = files.get(name);
        if (file == null) throw new FileNotFoundException(name);
        return new ByteArrayInputStream(file);
    }

    private static Map<String, byte[]> unpack() throws IOException {
        StringBuilder encoded = new StringBuilder();
        for (String part : BundledBytes.CHUNKS) encoded.append(part);
        byte[] archive = Base64.decode(encoded.toString(), Base64.NO_WRAP);
        Map<String, byte[]> entries = new HashMap<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(archive))) {
            byte[] buffer = new byte[16384];
            for (ZipEntry file; (file = zip.getNextEntry()) != null;) {
                if (file.isDirectory()) continue;
                ByteArrayOutputStream data = new ByteArrayOutputStream();
                for (int count; (count = zip.read(buffer)) != -1;) data.write(buffer,0,count);
                entries.put(file.getName(),data.toByteArray());
            }
        }
        return Collections.unmodifiableMap(entries);
    }
}
