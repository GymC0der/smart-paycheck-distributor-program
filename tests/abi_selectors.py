# Ethereum Keccak-256, with the legacy Keccak padding (not SHA3-256).
MASK=(1<<64)-1
RC=[0x0000000000000001,0x0000000000008082,0x800000000000808A,0x8000000080008000,0x000000000000808B,0x0000000080000001,0x8000000080008081,0x8000000000008009,0x000000000000008A,0x0000000000000088,0x0000000080008009,0x000000008000000A,0x000000008000808B,0x800000000000008B,0x8000000000008089,0x8000000000008003,0x8000000000008002,0x8000000000000080,0x000000000000800A,0x800000008000000A,0x8000000080008081,0x8000000000008080,0x0000000080000001,0x8000000080008008]
ROT=[[0,36,3,41,18],[1,44,10,45,2],[62,6,43,15,61],[28,55,25,21,56],[27,20,39,8,14]]
def rol(x,n): return ((x<<n)|(x>>(64-n)))&MASK
def keccak(data):
    r=136
    data=bytearray(data); data.append(1)
    data.extend(bytes((-len(data))%r)); data[-1]|=128
    a=[0]*25
    for off in range(0,len(data),r):
        for i in range(r//8): a[i]^=int.from_bytes(data[off+i*8:off+i*8+8],'little')
        for rc in RC:
            c=[a[x]^a[x+5]^a[x+10]^a[x+15]^a[x+20] for x in range(5)]
            d=[c[(x-1)%5]^rol(c[(x+1)%5],1) for x in range(5)]
            b=[0]*25
            for x in range(5):
                for y in range(5):
                    a[x+5*y]^=d[x]
                    b[y+5*((2*x+3*y)%5)]=rol(a[x+5*y],ROT[x][y])
            for x in range(5):
                for y in range(5):
                    a[x+5*y]=b[x+5*y]^((~b[(x+1)%5+5*y])&b[(x+2)%5+5*y])
            a[0]^=rc
    return b''.join(x.to_bytes(8,'little') for x in a)[:32]
assert keccak(b'').hex()=='c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
assert keccak(b'transfer(address,uint256)').hex()[:8]=='a9059cbb'
assert keccak(b'owner()').hex()[:8]=='8da5cb5b'
for sig in ['owner()','workers(address)','workerAddresses(uint256)','setWorker(address,uint256)','removeWorker(address)','deposit()','payWorkers()','getBalance()','getWorkerCount()']:
    print(sig, keccak(sig.encode()).hex()[:8])
