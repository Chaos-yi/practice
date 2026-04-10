import React from 'react';

// Define Coordinates type
interface Coordinates {
  lat: number;
  lng: number;
}

// Define props for the modal
interface MapModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (coords: Coordinates) => void;
  initialCoords?: Coordinates | null;
}

// Script loading status
type LoadingStatus = 'idle' | 'loading' | 'loaded' | 'error';

const SCRIPT_ID = 'amap-api-script';

const MapModal = ({ isOpen, onClose, onConfirm, initialCoords }: MapModalProps) => {
  // 使用useRef替代createRef以保持引用一致性
  const mapContainerRef = React.useRef<HTMLDivElement>(null);
  const mapInstanceRef = React.useRef<any>(null);
  const markerRef = React.useRef<any>(null);
  const [tempCoords, setTempCoords] = React.useState<Coordinates | null>(null);
  const [mapLoadStatus, setMapLoadStatus] = React.useState<LoadingStatus>('idle');
  const [error, setError] = React.useState<string | null>(null);
  const isScriptLoading = React.useRef(false);
  const initAttempts = React.useRef(0); // 跟踪初始化尝试次数
  const [mapDebugInfo, setMapDebugInfo] = React.useState<string>('等待初始化...');

  // 初始化地图
  const initMap = React.useCallback(() => {
    // 如果DOM元素不存在，增加尝试计数，当尝试次数小于3时继续尝试
    if (!mapContainerRef.current) {
      initAttempts.current += 1;
      if (initAttempts.current < 5) { // 增加到5次尝试
        setMapDebugInfo(`尝试 ${initAttempts.current}: 地图容器未准备好，将在300ms后重试`);
        // 延长延迟时间，给DOM更多时间准备
        setTimeout(initMap, 300);
        return;
      }
      setError("地图容器尚未准备好，请刷新页面重试。");
      setMapLoadStatus('error');
      return;
    }

    // 确认容器尺寸
    const container = mapContainerRef.current;
    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    setMapDebugInfo(`容器尺寸: ${containerWidth}x${containerHeight}px`);
    
    if (containerWidth === 0 || containerHeight === 0) {
      setError(`地图容器尺寸无效: ${containerWidth}x${containerHeight}，请调整样式或刷新重试`);
      setMapLoadStatus('error');
      return;
    }

    const AMap = (window as any).AMap;
    if (!AMap) {
      setError("高德地图API未加载。");
      setMapLoadStatus('error');
      return;
    }

    if (mapInstanceRef.current) {
      mapInstanceRef.current.destroy();
      mapInstanceRef.current = null;
      markerRef.current = null;
    }

    setError(null);
    initAttempts.current = 0; // 重置尝试计数

    try {
      // 确保容器可见
      container.style.visibility = 'visible';
      container.style.height = '100%';
      container.style.width = '100%';
      
      setMapDebugInfo(`开始创建地图实例，容器ID: ${container.id || '无ID'}`);
      
      // 使用默认北京坐标作为初始中心点
      const defaultCenter = [121.486130, 31.218661];
      const initialCenter = tempCoords ? [tempCoords.lng, tempCoords.lat] : defaultCenter;
      
      // 记录初始化参数
      setMapDebugInfo(`初始化参数: 中心点=[${initialCenter}], 缩放=11`);
      
      const map = new AMap.Map(mapContainerRef.current, {
        zoom: 11,
        center: initialCenter,
        viewMode: '2D',
        resizeEnable: true, // 允许调整大小
      });
      
      mapInstanceRef.current = map;

      // 添加控件
      AMap.plugin(['AMap.Scale', 'AMap.ToolBar'], () => {
        try {
          map.addControl(new AMap.Scale());
          map.addControl(new AMap.ToolBar());
        } catch (err) {
          console.error("Error adding map controls:", err);
        }
      });

      // 添加地图加载完成事件监听
      map.on('complete', () => {
        setMapDebugInfo(`地图渲染完成，当前中心点: ${map.getCenter()}, 缩放级别: ${map.getZoom()}`);
        
        // 显示标记
        if (tempCoords) {
          markerRef.current = new AMap.Marker({
            position: new AMap.LngLat(tempCoords.lng, tempCoords.lat),
            animation: 'AMAP_ANIMATION_DROP',  // 添加动画效果
            title: '已选位置'
          });
          map.add(markerRef.current);
          
          // 确保视图中心在标记上
          map.setCenter([tempCoords.lng, tempCoords.lat]);
        } else {
          // 如果没有初始坐标，在中国中心添加一个默认标记
          const defaultPosition = new AMap.LngLat(121.486130, 31.218661);
          map.setCenter(defaultPosition);
        }
      });

      // 点击地图事件
      map.on('click', (e: any) => {
        const lng = e.lnglat.getLng();
        const lat = e.lnglat.getLat();
        const newCoords = { lat, lng };
        setTempCoords(newCoords);
        setMapDebugInfo(`点击位置: ${lat.toFixed(6)}, ${lng.toFixed(6)}`);

        if (markerRef.current) {
          markerRef.current.setPosition(new AMap.LngLat(lng, lat));
        } else {
          markerRef.current = new AMap.Marker({
            position: new AMap.LngLat(lng, lat),
            animation: 'AMAP_ANIMATION_DROP',
            title: '选择位置'
          });
          map.add(markerRef.current);
        }
        
        // 确保视图中心在点击位置
        map.setCenter([lng, lat]);
      });

      setMapLoadStatus('loaded');
      setMapDebugInfo(`地图初始化完成，等待渲染...`);

    } catch (err) {
      console.error("AMap Initialization Error:", err);
      setError(`地图初始化失败: ${err instanceof Error ? err.message : String(err)}`);
      setMapDebugInfo(`初始化错误: ${err instanceof Error ? err.message : String(err)}`);
      setMapLoadStatus('error');
    }
  }, [tempCoords]);

  // 加载地图脚本
  React.useEffect(() => {
    if (!isOpen) return;
    
    setTempCoords(initialCoords || null);
    setError(null);
    initAttempts.current = 0; // 重置初始化尝试计数
    setMapDebugInfo('开始加载地图...');

    if (document.getElementById(SCRIPT_ID) && (window as any).AMap) {
      setMapDebugInfo('AMap脚本已存在且AMap对象可用');
      setMapLoadStatus('loaded');
      return;
    }

    if (document.getElementById(SCRIPT_ID)) {
      setMapDebugInfo('AMap脚本已存在但AMap对象未就绪');
      setMapLoadStatus('loading');
      return;
    }

    if (isScriptLoading.current) return;

    setMapLoadStatus('loading');
    isScriptLoading.current = true;
    setMapDebugInfo('准备加载AMap脚本...');

    const apiKey = process.env.REACT_APP_AMAP_KEY;
    const securityCode = process.env.REACT_APP_AMap_SECURITY;

    if (!apiKey) {
      setError("错误：未配置高德地图API Key");
      setMapDebugInfo('错误：未配置API Key');
      setMapLoadStatus('error');
      isScriptLoading.current = false;
      return;
    }

    setMapDebugInfo(`使用API Key: ${apiKey.substring(0, 4)}...`);

    // 全局回调
    (window as any).initAMap = () => {
      const AMap = (window as any).AMap;
      if (!AMap) {
        setError("地图接口回调异常");
        setMapDebugInfo('回调执行但AMap对象不存在');
        setMapLoadStatus('error');
        isScriptLoading.current = false;
        return;
      }

      if (AMap.SecurityConfig && securityCode) {
        AMap.SecurityConfig.securityJsCode = securityCode;
        setMapDebugInfo('安全密钥配置完成');
      } else if (!securityCode) {
        setMapDebugInfo('警告：未配置安全密钥');
      }
      
      setMapDebugInfo('AMap API 加载成功，准备初始化...');
      setMapLoadStatus('loaded');
      isScriptLoading.current = false;
    };

    // 创建脚本标签
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    const scriptUrl = `https://webapi.amap.com/maps?v=2.0&key=${apiKey}&plugin=AMap.Scale,AMap.ToolBar&callback=initAMap`;
    script.src = securityCode ? `${scriptUrl}&securityJsCode=${securityCode}` : scriptUrl;
    script.async = true;

    script.onerror = (e) => {
      setError("加载地图脚本失败");
      setMapDebugInfo(`脚本加载失败: ${e ? String(e) : '未知错误'}`);
      setMapLoadStatus('error');
      isScriptLoading.current = false;
    };

    document.head.appendChild(script);
    setMapDebugInfo('AMap脚本标签已添加到文档');

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.destroy();
        mapInstanceRef.current = null;
        markerRef.current = null;
        setMapDebugInfo('地图实例已销毁');
      }
    };
  }, [isOpen, initialCoords]);

  // 初始化地图实例
  React.useEffect(() => {
    if (isOpen && mapLoadStatus === 'loaded' && !mapInstanceRef.current) {
      setMapDebugInfo('地图API已加载，将在500ms后初始化地图...');
      // 延长延迟时间，确保DOM元素已完全渲染
      setTimeout(initMap, 500);
    }
    
    if (!isOpen && mapInstanceRef.current) {
      mapInstanceRef.current.destroy();
      mapInstanceRef.current = null;
      markerRef.current = null;
      setMapDebugInfo('地图实例已销毁（模态框关闭）');
    }
  }, [isOpen, mapLoadStatus, initMap]);

  // 确认坐标
  const handleConfirm = () => {
    if (tempCoords) {
      onConfirm(tempCoords);
    } else {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="map-modal-overlay" onClick={onClose}>
      <div 
        className="map-modal-container" 
        onClick={(e) => e.stopPropagation()}
      >
        {/* 右上角关闭按钮 */}
        <button
          onClick={onClose}
          className="map-modal-close-btn"
          aria-label="关闭"
          title="关闭"
        >
          ×
        </button>

        <div style={{ marginBottom: '15px' }}>
          <h2>地图选点</h2>
          <p>请在地图上点击选择位置。</p>
        </div>

        <div style={{ 
          flexGrow: 1, 
          minHeight: '400px', 
          position: 'relative', 
          border: '1px solid #ccc',
          overflow: 'hidden',
          background: '#f4f4f4'
        }}>
          {/* 确保地图容器具有固定的尺寸和样式 */}
          <div 
            id="amap-container" 
            ref={mapContainerRef} 
            style={{ 
              height: '100%', 
              width: '100%',
              position: 'absolute',
              top: 0,
              left: 0,
              visibility: 'visible',
              zIndex: 5
            }}
          ></div>
          
          {mapLoadStatus === 'loading' && (
            <div style={{
              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              backgroundColor: 'rgba(255, 255, 255, 0.8)', color: 'grey',
              zIndex: 10
            }}>
              地图加载中...
            </div>
          )}
          
          {mapLoadStatus === 'error' && (
            <div style={{
              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              backgroundColor: 'rgba(255, 255, 255, 0.8)', color: 'red',
              zIndex: 10
            }}>
              {error || '加载地图时发生错误'}
            </div>
          )}
        </div>

        {/* 调试信息区域
        <div style={{ 
          marginTop: '10px', 
          fontSize: '12px', 
          color: '#666', 
          backgroundColor: '#f7f7f7',
          padding: '5px',
          borderRadius: '4px',
          maxHeight: '60px',
          overflow: 'auto'
        }}>
          状态: {mapLoadStatus} | {mapDebugInfo}
        </div> */}

        <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#555', fontSize: '0.9em' }}>
            {tempCoords ? `已选: ${tempCoords.lng.toFixed(6)}, ${tempCoords.lat.toFixed(6)}` : '尚未选择位置'}
          </span>
          
          <button
            className="form-button primary-button"
            onClick={handleConfirm}
            disabled={!tempCoords || mapLoadStatus !== 'loaded'}
            style={{ 
              display: 'flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <span>确认位置</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M9 16.2L4.8 12L3.4 13.4L9 19L21 7L19.6 5.6L9 16.2Z" fill="currentColor" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default MapModal;