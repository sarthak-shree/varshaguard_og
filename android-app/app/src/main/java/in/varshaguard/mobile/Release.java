package in.varshaguard.mobile;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.Certificate;

public final class Release {
    public static final String BASE="https://raw.githubusercontent.com/sarthak-shree/varshaguard_og/android-releases/";
    public static final String PIN="090a7416d510c492c2fd306cb0f91a9e31f39673c42f46a0d23f3f2770907168";
    public final int code, minimum;
    public final String version, url, digest;
    public static String hex(byte[] bytes) {
        StringBuilder out=new StringBuilder();
        for(byte b:bytes) out.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        return out.toString();
    }
    public Release(String body, byte[] signature, Certificate cert) throws Exception {
        if(!PIN.equals(hex(MessageDigest.getInstance("SHA-256").digest(cert.getEncoded()))))
            throw new SecurityException();
        Signature verifier=Signature.getInstance("SHA256withRSA");
        verifier.initVerify(cert.getPublicKey());
        verifier.update(body.getBytes(StandardCharsets.UTF_8));
        if(!verifier.verify(signature)) throw new SecurityException();
        String[] f=body.split("[|]",-1);
        if(f.length!=7 || !f[0].equals("in.varshaguard.mobile")) throw new SecurityException();
        code=Integer.parseInt(f[1]);
        minimum=Integer.parseInt(f[2]);
        version=f[3]; url=f[4]; digest=f[5];
        long expires=Long.parseLong(f[6]);
        if(minimum<1 || code<minimum || !version.matches("[0-9]+[.][0-9]+[.][0-9]+")
            || !url.equals(BASE+"VarshaGuard-"+version+".apk")
            || !digest.matches("[a-f0-9]{64}") || expires<=System.currentTimeMillis())
            throw new SecurityException();
    }
}
