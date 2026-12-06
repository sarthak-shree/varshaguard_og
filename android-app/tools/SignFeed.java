import in.varshaguard.mobile.Release;
import java.nio.file.*;
import java.security.*;
import java.util.Base64;
import java.nio.charset.StandardCharsets;

// Run offline with JDK 17 after verifying APK signer, code and name using SDK tools.
public class SignFeed {
    public static void main(String[] args)throws Exception{
        Path apk=Path.of(args[0]);
        char[] pass=System.getenv("VG").toCharArray();
        KeyStore keys=KeyStore.getInstance(Path.of(args[1]).toFile(),pass);
        String hash=Release.hex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(apk)));
        String body=String.join("|","in.varshaguard.mobile",args[2],args[3],args[4],
            Release.BASE+apk.getFileName(),hash,Long.toString(System.currentTimeMillis()+90L*86400000));
        Signature s=Signature.getInstance("SHA256withRSA");
        s.initSign((PrivateKey)keys.getKey("vg",pass));
        s.update(body.getBytes(StandardCharsets.UTF_8));
        byte[] sig=s.sign();
        new Release(body,sig,keys.getCertificate("vg"));
        try{
            new Release(body+"0",sig,keys.getCertificate("vg"));
            throw new AssertionError("Tamper accepted");
        }catch(SecurityException expected){}
        Files.writeString(Path.of(args[5]),body+"\n"+Base64.getEncoder().encodeToString(sig)+"\n");
        System.out.println("Signature and tamper checks passed");
    }
}
