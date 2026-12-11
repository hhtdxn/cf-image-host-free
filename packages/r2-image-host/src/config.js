// 所有可调参数集中在这里，改这一个文件就够
export const CONFIG = {
  // 防盗链：只允许这些站点引用图片（留空表示只允许直接访问）
  hotlinkGuard: false,
  allowedReferers: ["你的域名.com"],
  allowOrigin: "*",
};