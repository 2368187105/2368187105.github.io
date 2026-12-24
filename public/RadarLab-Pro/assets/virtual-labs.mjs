// The desk and its local search share a single list of trusted lab destinations.
export const virtualLabs = [
  {"id":"range","title":"双目标测距","short":"测距","icon":"M2 15h4l3-10 4 15 3-9 2 4h4","question":"两个金属罐，为什么只有一个峰？","hint":"左右拖动 B 罐，拉开两个目标的间距","tags":"测距实验 距离分辨率 带宽 距离谱 距离FFT FMCW 双目标 两个峰"},
  {"id":"speed","title":"多普勒测速","short":"测速","icon":"M3 18a10 10 0 1 1 18 0H3zM12 15l5-6M6 12H4m16 0h-2M12 6V4","question":"车在靠近，还是在远离？","hint":"左右拖动车辆，改变速度和方向","tags":"测速实验 车速 多普勒 速度谱 Doppler FFT 速度模糊"},
  {"id":"angle","title":"阵列测角","short":"测角","icon":"M3 19h18M3 19L16 4M10 11a10 10 0 0 1 4 8M7 15a6 6 0 0 1 2 4","question":"距离相同，怎么分清左右？","hint":"左右拖动任意一人，改变两人的夹角","tags":"测角实验 方位角 AoA 角度 分辨率 天线 方位谱"},
  {"id":"cfar","title":"CFAR 检测","short":"检测","icon":"M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M2 12h20M9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0","question":"小船进了浪区，还能找到它吗？","hint":"左右拖动小船，看看检测结果怎么变","tags":"检测实验 恒虚警 恒虚警检测 门限 CFAR检测 噪声 海浪 虚警"},
  {"id":"multipath","title":"多径虚像","short":"多径","icon":"M2 4h20M3 18L12 5l9 13m-18 0h18M16 17l5 1-1-5","question":"一个人，怎么会有两条回波？","hint":"拖动人物或金属板，寻找多出来的回波","tags":"多径实验 鬼影 假目标 反射 镜像 multipath"},
  {"id":"breath","title":"呼吸微动","short":"微动","icon":"M3 12h4l2-5 4 10 2-5h6M5 17l7 5 7-5M3 8C2 3 8 0 12 5c4-5 10-2 9 3","question":"几毫米的起伏，雷达看得见吗？","hint":"上下拖动橙色滑块，改变胸口起伏","tags":"呼吸实验 微动实验 呼吸率 生命体征 呼吸监测 相位"},
  {"id":"mapping","title":"室内建图","short":"建图","icon":"M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3V5m7-3v17m6 3V5","question":"同一堵墙，为什么越扫越厚？","hint":"左右拖动扫描车，看地图如何一帧帧拼起来","tags":"建图实验 雷达SLAM SLAM建图 里程计 配准 点云 定位 ICP 地图"},
  {"id":"rd","title":"距离多普勒","short":"距速","icon":"M3 3v18h18M8 8h3v3H8zM15 14h3v3h-3zM15 5h3v3h-3z","question":"两辆车一样远，雷达能分开吗？","hint":"左右拖动车辆，观察亮点如何移动","tags":"距离速度图 距离多普勒图 热力图 RDM Range Doppler 二维FFT 2DFFT I/Q IQ 多chirp 回波 导入数据 同距异速 速度维 静态杂波"}
];
export const labRows = virtualLabs.map(({id,title,question,hint,tags})=>({
  kind:'lab', source:'虚拟雷达实验室', title:title+' · '+question,
  href:'./lab/#'+id, tags:'虚拟实验室 雷达实验室 在线仿真 '+tags, body:hint
}));
