/**
 * API配置文件
 * 集中管理所有API密钥和配置信息
 */

// 后端 API 配置
export const BACKEND_API = {
  baseUrl: process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000',
  endpoints: {
    process: 'process',
    newhouse: 'newhouse',
    custom: 'custom'
  }
};

// 高德地图API配置
export const AMAP_CONFIG = {
  key: process.env.REACT_APP_AMAP_KEY || '',
  version: '2.0',
  plugins: [],
  securityJsCode: process.env.REACT_APP_AMAP_SECURITY || '' // 使用环境变量中的安全密钥
};

// DeepSeek API配置
export const DEEPSEEK_CONFIG = {
  key: process.env.REACT_APP_DEEPSEEK_KEY || '',
  baseUrl: 'https://api.deepseek.com'
};

// 其他API配置...

/**
 * 获取安全的API URL（不包含密钥）
 * @param baseUrl 基础URL
 * @param endpoint 接口端点
 * @returns 完整但不包含密钥的URL
 */
export const getApiUrl = (baseUrl: string, endpoint: string): string => {
  return `${baseUrl}/${endpoint}`;
};

/**
 * 获取后端 API 完整 URL
 * @param endpoint 接口端点名称
 * @returns 完整的后端 API URL
 */
export const getBackendUrl = (endpoint: string): string => {
  return `${BACKEND_API.baseUrl}/${endpoint}`;
};

/**
 * 检查API密钥是否已配置
 * @param key API密钥
 * @returns 是否已配置
 */
export const isApiKeyConfigured = (key: string | undefined): boolean => {
  return !!key && key.length > 0;
};

// 导出默认配置
export default {
  backend: BACKEND_API,
  amap: AMAP_CONFIG,
  deepseek: DEEPSEEK_CONFIG
}; 