// The script and samples stay separate: the script contains only settings,
// never a source file name, CSV values, browser history or local paths.
export function samplesCSV(samples){
  if(!Number.isInteger(samples?.length)||samples.length<8||samples.length>65536)
    throw Error('请选择 8 至 65,536 个采样点。');
  const rows=['i,q'];
  for(const pair of samples){
    const real=typeof pair==='number';
    const i=real?pair:pair?.[0],q=real?0:pair?.[1];
    if((!real&&pair?.length!==2)||!Number.isFinite(i)||!Number.isFinite(q))
      throw Error('请检查单个 chirp 的 I/Q 采样值。');
    rows.push(i+','+q);
  }
  return rows.join('\n')+'\n';
}

// fs in MS/s, slope in MHz/µs. Use the original, unwindowed samples.
export function spectrumPython({fs,slope,window='hann',sign=1,nfft=null,removeMean=true},reference=false){
  if(![fs,slope].every(x=>Number.isFinite(x)&&x>0&&x<1e8)||
     !['hann','rect'].includes(window)||![1,-1].includes(sign)||typeof removeMean!=='boolean'||
     (nfft!==null&&(!Number.isInteger(nfft)||nfft<8||nfft>65536||(nfft&(nfft-1)))))
    throw Error('请检查采样率、斜率、窗函数、FFT 点数和频率方向。');

  const stem=reference?'radarlab_reference':'radarlab_spectrum';
  return String.raw`"""RadarLab Pro 单个 chirp 距离谱复现 · ${reference?'对照参数':'当前参数'} · Python 3.8+，只使用标准库

将同一次实验导出的 radarlab_samples.csv 和本脚本放在同一目录，运行
    python ${stem}.py
也可指定已改名的样本文件
    python ${stem}.py "my samples.csv"

输入为网页选中的原始样本 i,q，实信号的 q 为 0。不要预先去均值、
加窗或翻转 Q，也不要把频谱结果表、点云或多帧数据作为输入。
输出为脚本目录内的 ${stem}.csv。重名时自动编号。
"""
import csv
import math
from pathlib import Path
import sys


FS_MSPS = ${fs}       # 每秒百万采样点
SLOPE_MHZ_US = ${slope}  # 线性扫频斜率，MHz/µs
WINDOW = "${window}"  # hann 为对称 Hann 窗，rect 为矩形窗
SIGN = ${sign}           # -1 取负频率一侧，距离仍按拍频绝对值换算
NFFT = ${nfft??'None'}       # None 表示补零至不小于样本数的最小 2 次幂
REMOVE_MEAN = ${removeMean?'True':'False'}
C = 299792458  # m/s
HERE = Path(__file__).resolve().parent


def read_samples(path):
    samples = []
    with path.open(encoding="utf-8-sig", newline="") as handle:
        rows = csv.reader(handle)
        if next(rows, None) != ["i", "q"]:
            raise ValueError("请选择采样 CSV，表头应为 i,q。")
        for row in rows:
            if len(samples) >= 65536:
                raise ValueError("采样点数超过 65536。")
            try:
                i, q = map(float, row)
                if not (math.isfinite(i) and math.isfinite(q)):
                    raise ValueError
            except ValueError:
                raise ValueError(f"第 {rows.line_num} 行需要两个有限数值。") from None
            samples.append(complex(i, q))
    if len(samples) < 8:
        raise ValueError("至少需要 8 个采样点。")
    if all(z == samples[0] for z in samples):
        raise ValueError("采样值完全相同，未检出有效交流分量。")
    return samples


def fft_in_place(x):
    """基 2 FFT。先做位倒序排列，再逐级计算蝶形。"""
    size = len(x)
    j = 0
    for i in range(1, size):
        bit = size >> 1
        while j & bit:
            j ^= bit
            bit >>= 1
        j ^= bit
        if i < j:
            x[i], x[j] = x[j], x[i]

    step = 2
    while step <= size:
        half = step // 2
        for j in range(half):
            angle = -2 * math.pi * j / step
            twiddle = complex(math.cos(angle), math.sin(angle))
            for u in range(j, size, step):
                v = u + half
                t = twiddle * x[v]
                x[u], x[v] = x[u] + t, x[u] - t
        step *= 2


def spectrum(samples):
    n = len(samples)
    size = NFFT if NFFT is not None else 1 << (n - 1).bit_length()
    if not n <= size <= 65536 or size & (size - 1):
        raise ValueError("FFT 点数须为 2 的幂，不小于采样数且不超过 65536。")
    mean = 0j
    if REMOVE_MEAN:
        for z in samples:
            mean += complex(z.real / n, z.imag / n)
    x = [0j] * size
    for k, z in enumerate(samples):
        w = 0.5 - 0.5 * math.cos(2 * math.pi * k / (n - 1)) if WINDOW == "hann" else 1
        z -= mean
        x[k] = complex(z.real, SIGN * z.imag) * w
    fft_in_place(x)

    # 不含奈奎斯特频点。找峰时排除直流，归一化仍包含直流。
    mags = [abs(z) for z in x[:size // 2]]
    peak = max(range(1, len(mags)), key=mags.__getitem__)
    if mags[peak] <= 0 or not all(map(math.isfinite, mags)):
        raise ValueError("未检出有效交流分量，请核对采样值及频率方向。")
    ref = max(mags)
    db = [20 * math.log10(max(1e-6, m / ref)) for m in mags]
    df = FS_MSPS * 1e6 / size
    dr = C * df / (2 * SLOPE_MHZ_US * 1e12)
    if not math.isfinite(dr) or dr <= 0:
        raise ValueError("距离网格无效，请核对采样率和斜率。")
    return size, peak, db, df, dr


def save_spectrum(db, df, dr):
    index = 0
    while True:
        suffix = f"_{index}" if index else ""
        path = HERE / f"${stem}{suffix}.csv"
        try:
            handle = path.open("x", encoding="utf-8", newline="")
            break
        except FileExistsError:
            index += 1
    with handle:
        writer = csv.writer(handle)
        writer.writerow(["bin", "beat_Hz", "range_m", "relative_dB"])
        for k, value in enumerate(db):
            writer.writerow([k, SIGN * k * df, k * dr, value])
    return path


def main():
    if len(sys.argv) > 2:
        raise ValueError("用法 python ${stem}.py [CSV路径]")
    path = Path(sys.argv[1]) if len(sys.argv) == 2 else HERE / "radarlab_samples.csv"
    samples = read_samples(path)
    size, peak, db, df, dr = spectrum(samples)
    output = save_spectrum(db, df, dr)
    print(f"采样率 {FS_MSPS} MS/s  斜率 {SLOPE_MHZ_US} MHz/us  采样点 {len(samples)}")
    print(f"FFT {size}  窗 {WINDOW}  Q 符号 {SIGN:+d}  去均值 {REMOVE_MEAN}")
    print(f"主峰 bin={peak}  {SIGN * peak * df:.6f} Hz  {peak * dr:.6f} m  {db[peak]:.6f} dB")
    print(f"距离网格 {dr:.6f} m  理想分辨率 {dr * size / len(samples):.6f} m")
    print(f"输出文件 {output}")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, csv.Error) as error:
        sys.exit(f"无法复现距离谱。{error}")
`;
}
