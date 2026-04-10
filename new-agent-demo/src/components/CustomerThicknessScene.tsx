import React, { useState, ChangeEvent, useEffect, useRef } from 'react';
import './styles.css'; // Assuming styles.css contains base module styling
import MapModal from '../services/MapModal.tsx'; // Import from services
import * as echarts from 'echarts'; // 引入echarts
import { getBackendUrl } from '../config/api.ts'; // 导入API配置

// Interface for coordinates (optional but good practice)
interface Coordinates {
  lat: number;
  lng: number;
}

// 接口定义：客群基数数据（同时适用于产业和置换）
interface CustomerBaseData {
  local_pop: number; // 本地客群人数
  attract_pop: number; // 吸附客群人数
  total_pop: number; // 总客群人数
  attract_pop_list: { // 吸附客群来源的前10个板块及其吸附人数
    '板块'?: {[key: number]: string};
    '吸附人数'?: {[key: number]: number};
  };
}

// 接口定义：板块信息
interface BlockInfo {
  bk: string;
  onsale_house_name: string; // 在售典型项目
  price_range: string; // 典型项目主力总价段
  deal_num: number; // 典型项目近期成交套数
  house_type: string; // 典型项目类型
  bk_pop_home: number; // 板块居住人口
  bk_pop_work: number; // 板块工作人口
}

// 接口定义：等时圈人口信息
interface IsoPopInfo {
  transport_30mins_pop_home: number;
  transport_30mins_pop_work: number;
  driving_20mins_pop_home: number;
  driving_20mins_pop_work: number;
}

// 接口定义：客户视角信息
interface CustomerInfo {
  industry_view_od: CustomerBaseData; // 人迹产业视角
  change_view_od: CustomerBaseData; // 人迹置换视角
  industry_view_kf: CustomerBaseData; // 看房产业视角
  change_view_kf: CustomerBaseData; // 看房置换视角
}

// 接口定义：楼盘基本信息
interface PlotInfo {
  plot_name: string;
  lng: number;
  lat: number;
}

// 接口定义：后端返回的数据结构
interface AnalysisResponse {
  plot_info: PlotInfo;
  bk_info: BlockInfo;
  iso_pop_info: IsoPopInfo;
  customer_info: CustomerInfo;
}

const CompetitorAnalysisScene: React.FC = () => {
  // 表单字段状态
  const [propertyName, setPropertyName] = React.useState<string>('');
  
  // 地图状态
  const [isMapModalOpen, setIsMapModalOpen] = React.useState<boolean>(false);
  const [selectedCoords, setSelectedCoords] = React.useState<Coordinates | null>(null);
  const [locationInput, setLocationInput] = React.useState<string>('');

  // 分析结果状态
  const [analysisData, setAnalysisData] = React.useState<AnalysisResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);
  
  // 添加视角标签页状态
  const [activeTab, setActiveTab] = React.useState<'residence' | 'looking'>('residence');
  
  // 创建图表的引用
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  
  // 创建置换客群图表的引用
  const changeChartRef = useRef<HTMLDivElement>(null);
  const changeChartInstance = useRef<echarts.ECharts | null>(null);
  
  // 创建看房视角产业客群图表的引用
  const kfChartRef = useRef<HTMLDivElement>(null);
  const kfChartInstance = useRef<echarts.ECharts | null>(null);
  
  // 创建看房视角置换客群图表的引用
  const kfChangeChartRef = useRef<HTMLDivElement>(null);
  const kfChangeChartInstance = useRef<echarts.ECharts | null>(null);
  
  // 处理楼盘名称输入变化
  const handlePropertyNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPropertyName(e.target.value);
  };

  // 函数处理地图相关操作
  const handleOpenMapModal = () => {
    setIsMapModalOpen(true);
  };

  const handleCloseMapModal = () => {
    setIsMapModalOpen(false);
  };

  const handleConfirmMapSelection = (coords: Coordinates) => {
    setSelectedCoords(coords);
    setLocationInput(`${coords.lng},${coords.lat}`);
    setIsMapModalOpen(false);
  };

  const handleLocationInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    setLocationInput(e.target.value);
    // 尝试解析输入的经纬度
    try {
      const [lng, lat] = e.target.value.split(',').map(Number);
      if (!isNaN(lng) && !isNaN(lat)) {
        setSelectedCoords({ lng, lat });
      }
    } catch (error) {
      // 如果解析失败，不更新选中的位置
    }
  };

  // 开始分析函数 - 调用后端API
  const handleStartAnalysis = async () => {
    // 表单验证
    if (!propertyName.trim()) {
      setError('请输入项目名称');
      return;
    }
    if (!selectedCoords) {
      setError('请选择位置（可通过地图选点或输入经纬度）');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // 准备发送给后端的数据
      const requestData = {
        plot_name: propertyName,
        lng: selectedCoords.lng,
        lat: selectedCoords.lat
      };

      console.log('开始发送分析请求，数据:', requestData);

      // 发送请求到Flask后端
      const response = await fetch(getBackendUrl('custom'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(requestData)
      });

      // 解析并保存返回的数据
      const responseData = await response.json();
      console.log('分析返回数据:', responseData);
      
      // 检查是否返回了错误信息
      if (!response.ok || (responseData.rc && responseData.rc.code !== 200)) {
        // 特定错误处理：板块不存在
        if (responseData.rc && responseData.rc.code === 404 && responseData.rc.msg === '板块不存在') {
          setError('请选择上海市内的点位');
          return;
        }
        
        // 其他错误情况
        if (responseData.rc && responseData.rc.msg) {
          throw new Error(responseData.rc.msg);
        } else {
          throw new Error(`请求失败：${response.status} ${response.statusText}`);
        }
      }
      
      // 设置分析数据
      setAnalysisData(responseData);
      
    } catch (err) {
      console.error('分析请求出错:', err);
      setError(err instanceof Error ? err.message : '请求失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  };
  
  // 当analysisData或activeTab发生变化时，重新渲染图表
  useEffect(() => {
    // 窗口调整大小的处理函数
    const handleResize = () => {
      if (chartInstance.current) {
        chartInstance.current.resize();
      }
      if (changeChartInstance.current) {
        changeChartInstance.current.resize();
      }
      if (kfChartInstance.current) {
        kfChartInstance.current.resize();
      }
      if (kfChangeChartInstance.current) {
        kfChangeChartInstance.current.resize();
      }
    };
    
    // 创建柱状图渲染函数
    const renderBarChart = (
      chartRef: React.MutableRefObject<HTMLDivElement | null>,
      chartInstanceRef: React.MutableRefObject<echarts.ECharts | null>,
      attractPopList: any,
      gradientColors: Array<{offset: number, color: string}>
    ) => {
      if (!chartRef.current) return;
      
      // 初始化图表实例
      if (chartInstanceRef.current) {
        chartInstanceRef.current.dispose();
      }
      
      const chart = echarts.init(chartRef.current);
      chartInstanceRef.current = chart;
      
      // 提取数据
      const residentialBlocks = attractPopList['板块'] || {};
      const populationNumbers = attractPopList['吸附人数'] || {};
      
      // 准备图表数据 - 只取前10个数据
      const chartData: Array<{name: string, value: number}> = [];
      
      // 确保residentialBlocks有值
      if (Object.keys(residentialBlocks).length > 0) {
        for (let i = 0; i < 10 && i in residentialBlocks; i++) {
          chartData.push({
            name: residentialBlocks[i],
            value: populationNumbers[i] || 0
          });
        }
        
        // 按照吸附人数降序排序
        chartData.sort((a, b) => b.value - a.value);
        
        // 提取排序后的数据用于图表
        const xAxisData = chartData.map(item => item.name);
        const seriesData = chartData.map(item => item.value);
        
        // 设置图表选项
        const option = {
          tooltip: {
            trigger: 'axis',
            axisPointer: {
              type: 'shadow'
            },
            formatter: function(params) {
              const data = params[0];
              return `${data.name}: ${data.value.toFixed(0)} 人`;
            }
          },
          grid: {
            left: '3%',
            right: '3%',
            bottom: '5%',
            top: '12%',
            containLabel: true
          },
          xAxis: {
            type: 'category',
            data: xAxisData,
            axisLabel: {
              interval: 0,
              rotate: 45,
              textStyle: {
                fontSize: 12
              }
            }
          },
          yAxis: {
            type: 'value',
            name: '吸附人数',
            nameTextStyle: {
              padding: [0, 0, 0, 40]
            }
          },
          series: [
            {
              name: '吸附人数',
              type: 'bar',
              barWidth: '60%',
              data: seriesData,
              itemStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, gradientColors)
              },
              label: {
                show: true,
                position: 'top',
                fontSize: 12,
                color: '#333',
                distance: 5,
                backgroundColor: 'rgba(255, 255, 255, 0.7)',
                padding: [2, 4],
                borderRadius: 2
              }
            }
          ]
        };
        
        // 渲染图表
        chart.setOption(option);
      } else {
        // 如果没有数据，显示空图表
        const option = {
          title: {
            text: '暂无吸附客群数据',
            textStyle: {
              color: '#999',
              fontSize: 14
            },
            left: 'center',
            top: 'center'
          }
        };
        chart.setOption(option);
      }
    };
    
    // 清理现有图表实例
    const cleanupCharts = () => {
      if (chartInstance.current) {
        chartInstance.current.dispose();
        chartInstance.current = null;
      }
      if (changeChartInstance.current) {
        changeChartInstance.current.dispose();
        changeChartInstance.current = null;
      }
      if (kfChartInstance.current) {
        kfChartInstance.current.dispose();
        kfChartInstance.current = null;
      }
      if (kfChangeChartInstance.current) {
        kfChangeChartInstance.current.dispose();
        kfChangeChartInstance.current = null;
      }
    };
    
    // 根据当前活动标签渲染对应视角的图表
    if (activeTab === 'residence') {
      // 渲染人迹视角产业客群图表
      if (analysisData?.customer_info.industry_view_od.attract_pop_list) {
        const industryGradient = [
          { offset: 0, color: '#83bff6' },
          { offset: 0.5, color: '#188df0' },
          { offset: 1, color: '#188df0' }
        ];
        renderBarChart(
          chartRef as React.MutableRefObject<HTMLDivElement | null>, 
          chartInstance, 
          analysisData.customer_info.industry_view_od.attract_pop_list,
          industryGradient
        );
      }
      
      // 渲染人迹视角置换客群图表
      if (analysisData?.customer_info.change_view_od.attract_pop_list) {
        const changeGradient = [
          { offset: 0, color: '#f6b583' },
          { offset: 0.5, color: '#f08c28' },
          { offset: 1, color: '#e67e22' }
        ];
        renderBarChart(
          changeChartRef as React.MutableRefObject<HTMLDivElement | null>, 
          changeChartInstance, 
          analysisData.customer_info.change_view_od.attract_pop_list,
          changeGradient
        );
      }
    } else {
      // 渲染看房视角产业客群图表
      if (analysisData?.customer_info.industry_view_kf?.attract_pop_list) {
        const kfIndustryGradient = [
          { offset: 0, color: '#90caf9' },
          { offset: 0.5, color: '#42a5f5' },
          { offset: 1, color: '#1976d2' }
        ];
        renderBarChart(
          kfChartRef as React.MutableRefObject<HTMLDivElement | null>, 
          kfChartInstance, 
          analysisData.customer_info.industry_view_kf.attract_pop_list,
          kfIndustryGradient
        );
      }
      
      // 渲染看房视角置换客群图表
      if (analysisData?.customer_info.change_view_kf?.attract_pop_list) {
        const kfChangeGradient = [
          { offset: 0, color: '#ffcc80' },
          { offset: 0.5, color: '#ff9800' },
          { offset: 1, color: '#e65100' }
        ];
        renderBarChart(
          kfChangeChartRef as React.MutableRefObject<HTMLDivElement | null>, 
          kfChangeChartInstance, 
          analysisData.customer_info.change_view_kf.attract_pop_list,
          kfChangeGradient
        );
      }
    }

    // 添加窗口大小调整事件监听
    window.addEventListener('resize', handleResize);

    // 清理函数
    return () => {
      window.removeEventListener('resize', handleResize);
      cleanupCharts();
    };
  }, [analysisData, activeTab]);
  
  // 渲染函数：根据后端返回数据渲染"楼盘分析信息"模块
  const renderAnalysisInfo = () => {
    if (!analysisData || !analysisData.plot_info || !analysisData.bk_info || !analysisData.iso_pop_info) {
      return (
        <div className="empty-state">
          <p>请先填写上方楼盘信息并点击"开始分析"</p>
        </div>
      );
    }

    // 从后端数据中提取所需信息
    const { plot_name } = analysisData.plot_info;
    const { 
      bk,
      bk_pop_home, 
      bk_pop_work,
      onsale_house_name, 
      price_range, 
      deal_num, 
      house_type 
    } = analysisData.bk_info;
    const { 
      transport_30mins_pop_home, 
      transport_30mins_pop_work, 
      driving_20mins_pop_home, 
      driving_20mins_pop_work 
    } = analysisData.iso_pop_info;

    // 格式化数字显示，添加千分位分隔符
    const formatNumber = (num: number): string => {
      return num.toLocaleString('zh-CN');
    };

    // 创建分类数据
    const dataCategories = [
      {
        title: '板块人口数据',
        icon: '👥',
        items: [
          { label: '板块居住人口', value: formatNumber(bk_pop_home) },
          { label: '板块工作人口', value: formatNumber(bk_pop_work) }
        ]
      },
      {
        title: '30分钟轨交通勤圈',
        icon: '🚇',
        items: [
          { label: '居住人口', value: formatNumber(transport_30mins_pop_home) },
          { label: '工作人口', value: formatNumber(transport_30mins_pop_work) }
        ]
      },
      {
        title: '20分钟车行通勤圈',
        icon: '🚗',
        items: [
          { label: '居住人口', value: formatNumber(driving_20mins_pop_home) },
          { label: '工作人口', value: formatNumber(driving_20mins_pop_work) }
        ]
      }
    ];

    return (
      <div className="analysis-content">
        <div className="analysis-header">
          <div className="analysis-title-row">
            <div className="analysis-title-item">
              <span className="analysis-label">项目名称:</span>
              <span className="analysis-value highlight">{plot_name}</span>
            </div>
            <div className="analysis-title-item">
              <span className="analysis-label">所属板块:</span>
              <span className="analysis-value highlight">{bk}</span>
            </div>
          </div>
        </div>

        <div className="analysis-data-grid">
          {dataCategories.map((category, catIndex) => (
            <div key={catIndex} className="data-category-card">
              <div className="data-category-title">
                <span className="category-icon">{category.icon}</span>
                {category.title}
              </div>
              <div className="data-category-content">
                {category.items.map((item, itemIndex) => (
                  <div key={itemIndex} className="data-item">
                    <div className="data-label">{item.label}</div>
                    <div className="data-value">{item.value}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* 新增：在售典型项目信息展示 */}
        {onsale_house_name && (
          <div className="typical-project-info">
            <div className="typical-project-title">
              <span className="project-icon">🏢</span>
              板块在售典型项目
            </div>
            <div className="typical-project-data">
              <div className="typical-project-row">
                <div className="typical-data-item">
                  <span className="typical-label">项目名称:</span>
                  <span className="typical-value">{onsale_house_name}</span>
                </div>
                <div className="typical-data-item">
                  <span className="typical-label">项目类型:</span>
                  <span className="typical-value">{house_type}</span>
                </div>
              </div>
              <div className="typical-project-row">
                <div className="typical-data-item">
                  <span className="typical-label">主力总价段:</span>
                  <span className="typical-value">{price_range}</span>
                </div>
                <div className="typical-data-item">
                  <span className="typical-label">近两年成交套数:</span>
                  <span className="typical-value">{deal_num ? formatNumber(deal_num) : '暂无数据'}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  // 渲染函数：合并视角的客群基数模块
  const renderCustomerBaseWithTabs = () => {
    if (!analysisData || !analysisData.customer_info) {
      return (
        <div className="empty-state">
          <p>请先填写上方楼盘信息并点击"开始分析"</p>
        </div>
      );
    }

    // 检查当前视角的数据是否存在
    const viewType = activeTab === 'residence' ? 'od' : 'kf';
    const hasIndustryData = activeTab === 'residence' 
      ? !!analysisData.customer_info.industry_view_od 
      : !!analysisData.customer_info.industry_view_kf;
    const hasChangeData = activeTab === 'residence'
      ? !!analysisData.customer_info.change_view_od
      : !!analysisData.customer_info.change_view_kf;

    // 如果两种数据都不存在，显示提示信息
    if (!hasIndustryData && !hasChangeData) {
      return (
        <div className="empty-state">
          <p>{activeTab === 'residence' ? '暂无人迹视角客群数据' : '暂无看房视角客群数据'}</p>
        </div>
      );
    }

    // 格式化数字显示，添加千分位分隔符
    const formatNumber = (num: number): string => {
      return num.toLocaleString('zh-CN');
    };

    // 准备数据
    let industryLocalPop = 0;
    let industryAttractPop = 0;
    let industryTotalPop = 0;
    let industryLocalPercent = 0;
    let industryAttractPercent = 0;

    if (hasIndustryData) {
      const industryView = activeTab === 'residence' 
        ? analysisData.customer_info.industry_view_od 
        : analysisData.customer_info.industry_view_kf;
      industryLocalPop = industryView.local_pop || 0;
      industryAttractPop = industryView.attract_pop || 0;
      industryTotalPop = industryView.total_pop || 0;
      
      // 计算比例
      if (industryTotalPop > 0) {
        industryLocalPercent = Math.round((industryLocalPop / industryTotalPop) * 100);
        industryAttractPercent = Math.round((industryAttractPop / industryTotalPop) * 100);
      }
    }

    // 准备置换客群数据
    let changeLocalPop = 0;
    let changeAttractPop = 0;
    let changeTotalPop = 0;
    let changeLocalPercent = 0;
    let changeAttractPercent = 0;

    if (hasChangeData) {
      const changeView = activeTab === 'residence'
        ? analysisData.customer_info.change_view_od
        : analysisData.customer_info.change_view_kf;
      changeLocalPop = changeView.local_pop || 0;
      changeAttractPop = changeView.attract_pop || 0;
      changeTotalPop = changeView.total_pop || 0;
      
      // 计算比例
      if (changeTotalPop > 0) {
        changeLocalPercent = Math.round((changeLocalPop / changeTotalPop) * 100);
        changeAttractPercent = Math.round((changeAttractPop / changeTotalPop) * 100);
      }
    }

    return (
      <div className="tabbed-customer-base">
        {/* 标签页选择器 */}
        <div className="tab-selector">
          <button 
            className={`tab-button ${activeTab === 'residence' ? 'active' : ''}`}
            onClick={() => setActiveTab('residence')}
          >
            <span className="tab-icon">🏠</span>
            人迹视角
          </button>
          <button 
            className={`tab-button ${activeTab === 'looking' ? 'active' : ''}`}
            onClick={() => setActiveTab('looking')}
          >
            <span className="tab-icon">👁️</span>
            看房视角
          </button>
        </div>

        {/* 标签页内容 */}
        <div className="tab-content">
          <div className="customer-base-content">
            <div className="customer-base-columns">
              {/* 左栏：产业客群 */}
              <div className="customer-base-column">
                {/* 产业客群总量 */}
                <div className="data-category-card">
                  <div className="data-category-title">
                    <span className="category-icon">👥</span>
                    产业客群总量
                  </div>
                  <div className="data-category-content">
                    <div className="data-item">
                      <div className="data-label">总客群人数</div>
                      <div className="data-value">{formatNumber(industryTotalPop)}</div>
                    </div>
                  </div>
                </div>
                
                {/* 本地产业客群和吸附产业客群 */}
                <div className="analysis-data-grid">
                  <div className="data-category-card">
                    <div className="data-category-title">
                      <span className="category-icon">🏠</span>
                      本地产业客群
                    </div>
                    <div className="data-category-content">
                      <div className="data-item">
                        <div className="data-label">本地客群人数</div>
                        <div className="data-value">{formatNumber(industryLocalPop)}</div>
                      </div>
                      <div className="data-item">
                        <div className="data-label">占总客群比例</div>
                        <div className="data-value">{industryLocalPercent}%</div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="data-category-card">
                    <div className="data-category-title">
                      <span className="category-icon">🧲</span>
                      吸附产业客群
                    </div>
                    <div className="data-category-content">
                      <div className="data-item">
                        <div className="data-label">吸附客群人数</div>
                        <div className="data-value">{formatNumber(industryAttractPop)}</div>
                      </div>
                      <div className="data-item">
                        <div className="data-label">占总客群比例</div>
                        <div className="data-value">{industryAttractPercent}%</div>
                      </div>
                    </div>
                  </div>
                </div>
                
                {/* 吸附产业客群来源图表 */}
                <div className="attract-source-chart-wrapper">
                  <div className="chart-title">
                    <span className="chart-icon">📊</span>
                    吸附产业客群来源TOP10
                  </div>
                  <div className="chart-container" ref={activeTab === 'residence' ? chartRef : kfChartRef} style={{ height: '400px', width: '100%' }}></div>
                </div>
              </div>
              
              {/* 右栏：置换客群 */}
              <div className="customer-base-column">
                {/* 置换客群总量 */}
                <div className="data-category-card">
                  <div className="data-category-title">
                    <span className="category-icon">👥</span>
                    置换客群总量
                  </div>
                  <div className="data-category-content">
                    <div className="data-item">
                      <div className="data-label">总客群人数</div>
                      <div className="data-value">{formatNumber(changeTotalPop)}</div>
                    </div>
                  </div>
                </div>
                
                {/* 本地置换客群和吸附置换客群 */}
                <div className="analysis-data-grid">
                  <div className="data-category-card">
                    <div className="data-category-title">
                      <span className="category-icon">🏠</span>
                      本地置换客群
                    </div>
                    <div className="data-category-content">
                      <div className="data-item">
                        <div className="data-label">本地客群人数</div>
                        <div className="data-value">{formatNumber(changeLocalPop)}</div>
                      </div>
                      <div className="data-item">
                        <div className="data-label">占总客群比例</div>
                        <div className="data-value">{changeLocalPercent}%</div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="data-category-card">
                    <div className="data-category-title">
                      <span className="category-icon">🧲</span>
                      吸附置换客群
                    </div>
                    <div className="data-category-content">
                      <div className="data-item">
                        <div className="data-label">吸附客群人数</div>
                        <div className="data-value">{formatNumber(changeAttractPop)}</div>
                      </div>
                      <div className="data-item">
                        <div className="data-label">占总客群比例</div>
                        <div className="data-value">{changeAttractPercent}%</div>
                      </div>
                    </div>
                  </div>
                </div>
                
                {/* 吸附置换客群来源图表 */}
                <div className="attract-source-chart-wrapper">
                  <div className="chart-title">
                    <span className="chart-icon">📊</span>
                    吸附置换客群来源TOP10
                  </div>
                  <div className="chart-container" ref={activeTab === 'residence' ? changeChartRef : kfChangeChartRef} style={{ height: '400px', width: '100%' }}></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="customer-thickness-scene-wrapper">
      <div className="scene-container">
        <div className="customer-thickness-scene">
          <h1 className="scene-title">
            <span className="title-icon">📊</span>
            客户厚度分析
          </h1>

          {/* 1. 楼盘筛选表单 */}
          <section className="module filter-module">
            <h2 className="module-title">
              <span className="module-icon">📋</span>
              项目信息
            </h2>
            {error && (
              <div className="error-message-container">
                <div className="error-message">
                  <span className="error-icon">⚠️</span>
                  {error}
                </div>
              </div>
            )}
            <div className="form-grid">
              <div className="form-row form-row-flex full-width">
                <div className="property-name-wrapper flex-grow">
                  <label className="form-label" htmlFor="propertyName">项目名称:</label>
                  <input 
                    className="form-input" 
                    id="propertyName" 
                    type="text" 
                    placeholder="请输入项目名称"
                    value={propertyName}
                    onChange={handlePropertyNameChange}
                  />
                </div>
                <div className="location-input-wrapper flex-grow">
                  <label className="form-label" htmlFor="location">地理位置:</label>
                  <div className="input-with-button">
                    <input
                      className="form-input"
                      id="location"
                      type="text"
                      placeholder="输入(经度,纬度)或点击按钮选点"
                      value={locationInput}
                      onChange={handleLocationInputChange}
                    />
                    <button
                      type="button"
                      className="form-button icon-button"
                      onClick={handleOpenMapModal}
                      title="地图选点"
                    >
                      🗺️
                    </button>
                  </div>
                </div>
                <div className="analyze-button-wrapper">
                  <button 
                    className="form-button primary-button"
                    onClick={handleStartAnalysis}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <>
                        <span className="button-spinner"></span>
                        分析中...
                      </>
                    ) : (
                      <>
                        <span className="button-icon">📊</span>
                        开始分析
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. 泛客群基数模块 */}
          <section className="module analysis-info-module">
            <h2 className="module-title">
              <span className="module-icon">👪</span>
              泛客群基数
            </h2>
            {isLoading ? (
              <div className="loading-indicator">
                <div className="spinner"></div>
                <p>正在分析项目数据，请稍候...</p>
              </div>
            ) : (
              renderAnalysisInfo()
            )}
          </section>
          
          {/* 潜在客群基数模块 */}
          <section className="module customer-base-module">
            <h2 className="module-title">
              <span className="module-icon">🎯</span>
              潜在客群基数
            </h2>
            {isLoading ? (
              <div className="loading-indicator">
                <div className="spinner"></div>
                <p>正在分析项目数据，请稍候...</p>
              </div>
            ) : (
              renderCustomerBaseWithTabs()
            )}
          </section>
          
          {/* Map Modal Component */} 
          <MapModal
              isOpen={isMapModalOpen}
              onClose={handleCloseMapModal}
              onConfirm={handleConfirmMapSelection}
              initialCoords={selectedCoords}
          />
          
        </div>
        </div>
    </div>
  );
};

export default CompetitorAnalysisScene; 