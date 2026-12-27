package ua.env1ce.nmt;

import com.jcraft.jsch.*;
import java.io.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.zip.*;
import static java.nio.charset.StandardCharsets.UTF_8;

// Single-branch, one-file snapshots only. Never checks out files or executes repository contents.
final class SnapshotGit implements AutoCloseable {
    static final String REPO="Env1ce/nmt-progress.git", REF="refs/heads/main", ZERO="0000000000000000000000000000000000000000";
    static final String HOST="ssh.github.com", HOSTKEY="[ssh.github.com]:443 ecdsa-sha2-nistp256 AAAAE2VjZHNhLXNoYTItbmlzdHAyNTYAAAAIbmlzdHAyNTYAAABBBEmKSENjQEezOmxkZMy7opKgwFB9nkt5YRrYMjNuG5N87uRgg6CLrbo5wAdT/y6v0mKV0U2w0WZ2YB/++Tpockg=\n";
    final Session session;
    String head;
    static byte[] bytes(String s){return s.getBytes(UTF_8);}
    static void check(boolean ok) throws IOException {if(!ok) throw new IOException("Invalid progress snapshot");}
    static synchronized void provision(File home, File pub) throws Exception {
        File key=new File(home,"progress.key");
        if(!key.exists()) {
            check(home.isDirectory() || home.mkdirs());
            KeyPair kp=KeyPair.genKeyPair(new JSch(),KeyPair.RSA,3072);
            File tmp=new File(home,"progress.key.tmp");
            try {
                kp.writePrivateKey(tmp.getPath());
                check(tmp.renameTo(key));
            } finally {kp.dispose();}
        }
        if(!pub.isFile()){
            KeyPair kp=KeyPair.load(new JSch(),key.getPath());
            try {kp.writePublicKey(pub.getPath(),"MiiNMT");} finally {kp.dispose();}
        }
    }
    SnapshotGit(File home) throws Exception {
        JSch ssh=new JSch();
        ssh.setKnownHosts(new ByteArrayInputStream(bytes(HOSTKEY)));
        ssh.addIdentity(new File(home,"progress.key").getPath());
        session=ssh.getSession("git",HOST,443);
        session.setConfig("StrictHostKeyChecking","yes");
        session.setConfig("PreferredAuthentications","publickey");
        session.setConfig("server_host_key","ecdsa-sha2-nistp256");
        session.setConfig("PubkeyAcceptedAlgorithms","rsa-sha2-512,rsa-sha2-256");
        session.setTimeout(13000);
        session.connect(13000);
    }
    public void close(){session.disconnect();}
    static byte[] read(InputStream in,int n) throws IOException{
        byte[] b=new byte[n]; new DataInputStream(in).readFully(b);return b;
    }
    static byte[] packet(InputStream in) throws IOException {
        int n=Integer.parseInt(new String(read(in,4),UTF_8),16);
        if(n==0)return null;
        check(n>=4 && n<=65520);return read(in,n-4);
    }
    static void send(OutputStream out,String s) throws IOException {
        byte[] b=bytes(s);
        out.write(bytes(String.format(Locale.ROOT,"%04x",b.length+4)));out.write(b);
    }
    static void flush(OutputStream out) throws IOException {out.write(bytes("0000"));out.flush();}
    static String refs(InputStream in) throws IOException {
        String sha=ZERO;
        for(byte[] pkt;(pkt=packet(in))!=null;){
            String line=new String(pkt,UTF_8).split("\0",2)[0].trim();
            if(line.endsWith(" "+REF)){
                check(line.matches("[a-f0-9]{40} "+REF));sha=line.substring(0,40);
            } else if(line.startsWith("ERR")) throw new IOException("Git access failed");
        }
        return sha;
    }
    ChannelExec open(String cmd) throws Exception {
        ChannelExec ch=(ChannelExec)session.openChannel("exec");
        ch.setCommand(cmd+" '"+REPO+"'");return ch;
    }
    String fetch() throws Exception {
        ChannelExec ch=open("git-upload-pack");
        InputStream in=ch.getInputStream();OutputStream out=ch.getOutputStream();
        try {
            ch.connect(12000);
            head=refs(in);
            if(head.equals(ZERO)){flush(out);return null;}
            send(out,"want "+head+" side-band-64k no-progress\n");
            send(out,"deepen 1\n");flush(out);
            while(packet(in)!=null){} // shallow boundary
            send(out,"done\n");out.flush();
            check("NAK".equals(new String(packet(in),UTF_8).trim()));
            ByteArrayOutputStream data=new ByteArrayOutputStream();
            for(byte[] part;(part=packet(in))!=null;){
                check(part.length>0 && part[0]!=3);
                if(part[0]==1)data.write(part,1,part.length-1);
                check(data.size()<2000000);
            }
            return unpack(data.toByteArray(),head);
        } finally {ch.disconnect();}
    }
    static String hex(byte[] b){
        StringBuilder s=new StringBuilder();
        for(byte x:b)s.append(String.format(Locale.ROOT,"%02x",x&255));
        return s.toString();
    }
    static byte[] hash(byte[] data) throws Exception {return MessageDigest.getInstance("SHA-1").digest(data);}
    static byte[] id(String type,byte[] body) throws Exception {
        MessageDigest d=MessageDigest.getInstance("SHA-1");
        d.update(bytes(type+" "+body.length+"\0"));return d.digest(body);
    }
    static byte[] tree(byte[] blob) throws Exception{
        ByteArrayOutputStream t=new ByteArrayOutputStream();
        t.write(bytes("100644 progress.json\0"));t.write(id("blob",blob));return t.toByteArray();
    }
    static String unpack(byte[] raw,String expected) throws Exception {
        check(raw.length>=32);
        int end=raw.length-20;
        check(Arrays.equals(hash(Arrays.copyOf(raw,end)),Arrays.copyOfRange(raw,end,raw.length)));
        DataInputStream s=new DataInputStream(new ByteArrayInputStream(raw,0,end));
        check(s.readInt()==0x5041434b && s.readInt()==2 && s.readInt()==3);
        byte[][] obj=new byte[4][];
        for(int j=0;j<3;j++){
            int b=s.readUnsignedByte(), type=(b>>4)&7, n=b&15, shift=4;
            check(type>=1 && type<=3 && obj[type]==null);
            while((b&128)!=0){
                check(shift<=18);b=s.readUnsignedByte();n|=(b&127)<<shift;shift+=7;
            }
            check(n<=1500000);
            Inflater z=new Inflater();
            try{
                z.setInput(raw,end-s.available(),s.available());
                byte[] content=new byte[n+1];
                int pos=0;
                while(!z.finished()){
                    int got=z.inflate(content,pos,content.length-pos);
                    check(got>0||z.finished());pos+=got;
                }
                check(pos==n);
                s.skipBytes(z.getTotalIn()); obj[type]=Arrays.copyOf(content,n);
            }finally{z.end();}
        }
        check(s.available()==0 && Arrays.equals(obj[2],tree(obj[3])));
        check(hex(id("commit",obj[1])).equals(expected));
        check(new String(obj[1],UTF_8).startsWith("tree "+hex(id("tree",obj[2]))+"\n"));
        return new String(obj[3],UTF_8);
    }
    static void object(DataOutputStream out,int type,byte[] body) throws Exception {
        int size=body.length, b=(type<<4)|(size&15);size>>>=4;
        while(size!=0){out.writeByte(b|128);b=size&127;size>>>=7;}
        out.writeByte(b);
        DeflaterOutputStream z=new DeflaterOutputStream(out);
        z.write(body);z.finish();
    }
    // Compare-and-swap the parent ref. The caller fetches and re-merges on a race.
    boolean push(String json) throws Exception {
        byte[] blob=bytes(json+"\n"), tree=tree(blob);
        check(blob.length<=1500000);
        String actor="Mii NMT <noreply@github.com> "+System.currentTimeMillis()/1000+" +0000\n";
        byte[] commit=bytes("tree "+hex(id("tree",tree))+"\n"+(ZERO.equals(head)?"":"parent "+head+"\n")+
            "author "+actor+"committer "+actor+"\nSync progress\n");
        String next=hex(id("commit",commit));
        ByteArrayOutputStream stream=new ByteArrayOutputStream();
        DataOutputStream pack=new DataOutputStream(stream);
        pack.writeInt(0x5041434b);pack.writeInt(2);pack.writeInt(3);
        object(pack,1,commit);object(pack,2,tree);object(pack,3,blob);
        pack.write(hash(stream.toByteArray()));
        ChannelExec ch=open("git-receive-pack");
        InputStream in=ch.getInputStream(); OutputStream out=ch.getOutputStream();
        try{
            ch.connect(12000);
            if(!refs(in).equals(head)){flush(out);return false;}
            send(out,head+" "+next+" "+REF+"\0report-status\n");
            flush(out);stream.writeTo(out);out.flush();
            check(new String(packet(in),UTF_8).trim().equals("unpack ok"));
            return new String(packet(in),UTF_8).trim().equals("ok "+REF);
        }finally{ch.disconnect();}
    }
}
