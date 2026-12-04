# 练习2-hashforge 许可证还原：从加密字节码镜像里解出 22 字符 PRO 密钥

### 题目简介

hashforge 3.1.0 是本地校验和/清单校验工具（C + MinGW x64，已 strip 符号）。TRIAL 版清单最多 3 条，超过就提示"unlock PRO"。许可证校验被搬进一个自制的 8 寄存器字节码 VM：.rdata 里只有 534 字节的加密镜像，运行时用密钥流解密到栈上再解释执行。镜像里没有明文密钥，字符串里也搜不到 flag{。你的任务：静态逆向出解密密钥流与 VM 指令集，反解唯一的 22 字符许可证（形如 flag{...}），并用它真实解锁 PRO 模式。

### 难度

🌟🌟🌟

### 分步目标

- 确认二进制无明文密钥：strings 找不到 flag{，unlock 失败只给 E-LIC；定位 unlock 子命令 → IsDebuggerPresent 自检 → vm\_check 解释循环（动态调试会被 E-INTEGRITY 挡住，建议先静态分析）
- 在 .rdata 找到 534 字节加密镜像，并还原解密密钥流 ks(j) \= (((j\*31)+0x5D)&0xFF) \^ (j\>\>2) 以及 memcpy 到栈缓冲区的解码循环
- 还原 VM 指令集与取指格式（LEN/IN/XRR/XRI/ADR/ADI/ROL/CHK/OK/BAD/MOV，8 个 8 位寄存器、跨字符累加器 acc\=r1），能写出一份反汇编或等价解释器
- 利用 LEN\=22 与逐字符 CHK 反解出全部 22 个字节（注意 acc 的跨字符耦合，必须按索引顺序推进），得到唯一密钥 flag{...}
- 真实执行 \`hashforge.exe unlock 你的密钥\` 必须输出 [OK] license accepted 与 token: HF-PRO-XXXXXXXX；再用 \`hashforge.exe verify demo.manifest --key 你的密钥\` 让 5 条清单全部通过（summary 显示 PRO）
- 提交内容：22 字符密钥 + 不超过 15 行的还原说明（镜像文件偏移、密钥流公式、指令集要点、反解方法）

### 提交格式：

```text
提交 22 字符密钥（形如 flag{...}，大小写敏感）。

本地真实执行：cd /d C:\Users\10490\.dsh\reverse-master\samples 后 hashforge.exe unlock 你的密钥 → 必须输出 [OK] license accepted 和 token: HF-PRO-XXXXXXXX，并且 hashforge.exe verify demo.manifest --key 你的密钥 要 5 条全 OK、summary ... (PRO)。

附 ≤15 行还原说明：镜像在文件中的偏移、密钥流公式、VM 指令格式要点、你是如何反解的（脚本也行）。

密钥 / flag：直接贴出来或写进 workspace\ 下的答案文件

还原说明与脚本：sourcePath 指向你的脚本或说明文件（例如 C:\Users\10490\.dsh\reverse-master\workspace\solve_hashforge.py）
```

### 练习

根据题目简介，这是一个清单校验工具，并且用了自制的8寄存器字节码VM，执行测试一下：

![image](assets/image-20261203205445-5t0zqbg.png)

拖入IDA中静态分析，C写的程序反编译后的效果好一些：

![image](assets/image-20261203210559-lo2owdk.png)

往下找到unlock的地方：

![image](assets/image-20261203210702-gxlhtm8.png)

然后发现sub_140001810这个函数是核心校验函数，需要返回值为0才可以校验成功，进入查看：

![image](assets/image-20261203211549-xao0gsi.png)

跟题目简介说的一样，是一个小型的vm，一开始读取了rdata里面的加密数据：

![image](assets/image-20261203211639-dh6qi5l.png)

再往下就是根据解密出来的vm指令流进行执行：

![image](assets/image-20261203212450-4kflaq9.png)

首先需要解密出虚拟机的指令字节流，先用ida把加密的指令流提取出来：

![image](assets/image-20261203212825-fyksuwz.png)

然后写python脚本处理：

```python
with open("./export_results.txt", "r", encoding="utf-8") as f:
    data = f.read().split(" ")
key = 93
ins = []
data = [int(d, 16) for d in data]
for i in range(len(data)):
    tmp = (key ^ data[i]) & 0xFF
    key += 31
    ins.append(((i >> 2) ^ tmp) & 0xFF)
print(ins)
```

运行后输出解密后的vm指令：

![image](assets/image-20261203213617-waaafit.png)

接下来是还原虚拟机每条指令对应的操作，还是根据ida的静态分析结果逐条写入python中：

```python

v24 = [0] * 8
license_str = "flag{test12345678910}"
license_len = len(license_str)
def print_log(msg,inst, data1, data2):
    print(v24)
    print(f"{msg}:{inst}, {data1}, {data2}")
def vm(inst):
    next_offset = 0
    global v24
    if inst[0] == 0:#为0的时候跳过
        next_offset += 1
        print_log("nop", inst[0], -1, -1)
    elif inst[0] == 1:#为1的时候相当于把data2赋值给v24[data1 & 7]
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = data2
        print_log("把data2赋值给v24[data1 & 7]", inst[0], data1, data2)
    elif inst[0] == 2:#为2的时候相当于把data1当做下标对应的license_str中的字符对应的1字节赋值给v24[data1 & 7]
        data1 = inst[1]
        data2 = inst[2]
        if data2 >= license_len:
            print_log("下标超出长度", inst[0], data1, data2)
            return -1#校验失败
        next_offset += 3
        v24[data1 & 7] = ord(license_str[data2])
        print_log("把data1当做下标对应的license_str中的字符对应的1字节赋值给v24[data1 & 7]", inst[0], data1, data2)
    elif inst[0] == 3:#为3的时候相当于data1和data2都当下标，然后v24两个下标的值互相异或
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] ^ v24[data2 & 7]) & 0xFF
        print_log("data1和data2都当下标，然后v24两个下标的值互相异或", inst[0], data1, data2)
    elif inst[0] == 4:#直接跟data2异或
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] ^ data2) & 0xFF
        print_log("直接跟data2异或", inst[0], data1, data2)
    elif inst[0] == 5:#为5的时候相当于data1和data2都当下标，然后v24两个下标的值相加
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] + v24[data2 & 7]) & 0xFF
        print_log("data1和data2都当下标，然后v24两个下标的值相加", inst[0], data1, data2)
    elif inst[0] == 6:#直接跟data2相加
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] + data2) & 0xFF
        print_log("直接跟data2相加", inst[0], data1, data2)
    elif inst[0] == 7:#循环左移
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = ((v24[data1 & 7] << data2) & 0xFF) | ((v24[data1 & 7] >> (8-data2)) & 0xFF)
        print_log("循环左移data2位", inst[0], data1, data2)
    elif inst[0] == 8:#判定是否相等
        data1 = inst[1]
        data2 = inst[2]
        if v24[data1 & 7] == data2:
            next_offset += 3
            print_log("判定v24[data1 & 7]和data2是否相等", inst[0], data1, data2)
        else:
            print_log("v24[data1 & 7]和data2不相等", inst[0], data1, data2)
            return -1#校验失败
    elif inst[0] == 9:
        data1 = inst[1]
        if data1 != license_len:
            print_log("判断license的长度是否等于data1失败", inst[0], data1, -1)
            return -1#校验失败
        print_log("license的长度校验成功，等于data1", inst[0], data1, -1)
        next_offset += 2
    elif inst[0] == 10:
        print_log("license校验成功", inst[0], -1, -1)
        return 0#校验成功
    elif inst[0] == 11:
        print_log("license校验失败", inst[0], -1, -1)
        return -1#校验失败
    elif inst[0] == 12:
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = v24[data2 & 7]
        print_log("v24[data1 & 7] = v24[data2 & 7]", inst[0], data1, data2)
    else:
        print_log("license校验失败", inst[0], -1, -1)
        return -1#失败
    return next_offset

with open("./export_results.txt", "r", encoding="utf-8") as f:
    data = f.read().split(" ")
key = 93
ins = []
data = [int(d, 16) for d in data]
for i in range(len(data)):
    tmp = (key ^ data[i]) & 0xFF
    key += 31
    ins.append(((i >> 2) ^ tmp) & 0xFF)
print(ins)
result = 0
while True:
    ins = ins[result:]
    result = vm(ins)
    if result == -1 or result == 0:
        break
```

随便用一个flag测试：

![image](assets/image-20261203230352-ontypld.png)

在第一条指令处失败，指令为9，是判断长度的，修改flag为22长度，再次尝试：

![image](assets/image-20261204094415-v5gfeh2.png)

执行了很多步停下了，从最开始往下慢慢分析指令，首先是校验长度是否是22：

![image](assets/image-20261204094520-9rf2hyl.png)

然后是对下标为0的字节做判定，先提起到v24[0]，然后v24[0]和v24[1]进行异或，然后循环左移1位，然后跟data2（这里是44）相加，然后判定是否跟常数248相等：

![image](assets/image-20261204095236-x2b1dva.png)

再看下一个，把下标为0的字节提取到v24[2]，然后v24[1]跟v24[2]异或，然后跟data2（这里为5）相加，然后下标为1的字节提取出来到v24[0]，然后v24[0]和v24[1]进行异或，然后循环左移2位，然后跟data2（这里为9）相加，然后判定是否跟常数37相等：

![image](assets/image-20261204095512-cvgl722.png)

后面都是这样直到判定失败，也就是判定完flag{后失败了，我感觉可以试一下逐字节爆破，判定条件就是是否继续往下执行，修改一下刚才的python脚本试一下：

```python

v24 = [0] * 8
license_str = [ord('f'), ord('l'), ord('a'), ord('g'), ord('{')]
license_str = license_str + [ord(' ')] * 16 + [ord('}')]
license_len = 22
def print_log(msg,inst, data1, data2):
    print(v24)
    print(f"{msg}:{inst}, {data1}, {data2}")
def vm(inst):
    next_offset = 0
    global v24
    if inst[0] == 0:#为0的时候跳过
        next_offset += 1
        print_log("nop", inst[0], -1, -1)
    elif inst[0] == 1:#为1的时候相当于把data2赋值给v24[data1 & 7]
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = data2
        print_log("把data2赋值给v24[data1 & 7]", inst[0], data1, data2)
    elif inst[0] == 2:#为2的时候相当于把data1当做下标对应的license_str中的字符对应的1字节赋值给v24[data1 & 7]
        data1 = inst[1]
        data2 = inst[2]
        if data2 >= license_len:
            print_log("下标超出长度", inst[0], data1, data2)
            return -1#校验失败
        next_offset += 3
        v24[data1 & 7] = license_str[data2]
        print_log("把data2当做下标对应的license_str中的字符对应的1字节赋值给v24[data1 & 7]", inst[0], data1, data2)
    elif inst[0] == 3:#为3的时候相当于data1和data2都当下标，然后v24两个下标的值互相异或
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] ^ v24[data2 & 7]) & 0xFF
        print_log("data1和data2都当下标，然后v24两个下标的值互相异或", inst[0], data1, data2)
    elif inst[0] == 4:#直接跟data2异或
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] ^ data2) & 0xFF
        print_log("直接跟data2异或", inst[0], data1, data2)
    elif inst[0] == 5:#为5的时候相当于data1和data2都当下标，然后v24两个下标的值相加
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] + v24[data2 & 7]) & 0xFF
        print_log("data1和data2都当下标，然后v24两个下标的值相加", inst[0], data1, data2)
    elif inst[0] == 6:#直接跟data2相加
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = (v24[data1 & 7] + data2) & 0xFF
        print_log("直接跟data2相加", inst[0], data1, data2)
    elif inst[0] == 7:#循环左移
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = ((v24[data1 & 7] << data2) & 0xFF) | ((v24[data1 & 7] >> (8-data2)) & 0xFF)
        print_log("循环左移data2位", inst[0], data1, data2)
    elif inst[0] == 8:#判定是否相等
        data1 = inst[1]
        data2 = inst[2]
        if v24[data1 & 7] == data2:
            next_offset += 3
            print_log("判定v24[data1 & 7]和data2是否相等", inst[0], data1, data2)
        else:
            print_log("v24[data1 & 7]和data2不相等", inst[0], data1, data2)
            return -1#校验失败
    elif inst[0] == 9:
        data1 = inst[1]
        if data1 != license_len:
            print_log("判断license的长度是否等于data1失败", inst[0], data1, -1)
            return -1#校验失败
        print_log("license的长度校验成功，等于data1", inst[0], data1, -1)
        next_offset += 2
    elif inst[0] == 10:
        print_log("license校验成功", inst[0], -1, -1)
        return 0#校验成功
    elif inst[0] == 11:
        print_log("license校验失败", inst[0], -1, -1)
        return -1#校验失败
    elif inst[0] == 12:
        data1 = inst[1]
        data2 = inst[2]
        next_offset += 3
        v24[data1 & 7] = v24[data2 & 7]
        print_log("v24[data1 & 7] = v24[data2 & 7]", inst[0], data1, data2)
    else:
        print_log("license校验失败", inst[0], -1, -1)
        return -1#失败
    return next_offset

with open("./export_results.txt", "r", encoding="utf-8") as f:
    data = f.read().split(" ")
key = 93
ins = []
data = [int(d, 16) for d in data]
for i in range(len(data)):
    tmp = (key ^ data[i]) & 0xFF
    key += 31
    ins.append(((i >> 2) ^ tmp) & 0xFF)
print(ins)


for i in range(5,21):
    step_count = {}
    for test in range(0x20, 0x7f):
        license_str[i] = test
        now_step_count = 0
        result = 0
        tmp_ins = ins
        v24 = [0] * 8
        while True:
            tmp_ins = tmp_ins[result:]
            result = vm(tmp_ins)
            now_step_count += 1
            if result == -1 or result == 0:
                break
        step_count[test] = now_step_count
    k_max = 0
    v_max = 0
    for k,v in step_count.items():
        if v_max < v:
            v_max = v
            k_max = k
    print(k_max, v_max)
    license_str[i] = k_max
print(''.join([chr(c) for c in license_str]))
```

运行后几秒钟爆破出了flag：

![image](assets/image-20261204104915-kxgsczc.png)

测试成功：

![image](assets/image-20261204104926-43ydrwq.png)

给AI提交答案：

```text
flag{Vm_Bytec0de_Undo}
C:\Users\10490\.dsh\reverse-master\samples>hashforge.exe unlock flag{Vm_Bytec0de_Undo}
[OK] license accepted
token: HF-PRO-D70A18B6
mode : PRO (unlimited manifests)

C:\Users\10490\.dsh\reverse-master\samples>hashforge.exe verify demo.manifest
line 2: OK   fnv1a foobar
line 3: OK   djb2 a
line 4: OK   sdbm abc
TRIAL limit reached (3 entries): unlock PRO to verify larger manifests

C:\Users\10490\.dsh\reverse-master\samples>hashforge.exe verify demo.manifest --key flag{Vm_Bytec0de_Undo}
line 2: OK   fnv1a foobar
line 3: OK   djb2 a
line 4: OK   sdbm abc
line 5: OK   fnv1a a
line 6: OK   fnv1a
summary: 5 entries, 0 failed (PRO)

C:\Users\10490\.dsh\reverse-master\samples>
还原脚本路径：C:\Users\10490\.dsh\reverse-master\workspace\solve.py
```

给AI提交答案，AI给出点评：

![image](assets/image-20261204105752-fpjx05b.png)

### 总结

三颗星直接出了一个小型vm的题，分析vm的逻辑发现它是逐个推进的，只需要一个字节一个字节判断谁执行的指令流更长就行，难度还行

‍
