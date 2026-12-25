import os,sys,socket,base64,urllib.parse
u=urllib.parse.urlparse(os.environ['https_proxy'])
host,port=sys.argv[1],int(sys.argv[2])
s=socket.create_connection((u.hostname,u.port))
auth=base64.b64encode(f"{u.username}:{u.password}".encode()).decode()
s.sendall(f"CONNECT {host}:{port} HTTP/1.1\r\nHost: {host}:{port}\r\nProxy-Authorization: Basic {auth}\r\n\r\n".encode())
buf=b''
while b'\r\n\r\n' not in buf: buf+=s.recv(4096)
if b' 200 ' not in buf.split(b'\r\n')[0]: sys.exit(buf[:200])
import select
while True:
    r,_,_=select.select([s,sys.stdin.buffer],[],[])
    if s in r:
        d=s.recv(65536)
        if not d: break
        sys.stdout.buffer.write(d); sys.stdout.buffer.flush()
    if sys.stdin.buffer in r:
        d=os.read(0,65536)
        if not d: break
        s.sendall(d)
