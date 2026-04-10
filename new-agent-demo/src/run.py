import os
import time
import json
import requests
import warnings
import numpy as np
import pandas as pd
from tqdm import tqdm
from dotenv import load_dotenv
from sklearn.preprocessing import MinMaxScaler
from mdt_biz_utils.geometry import nearest_kdtree
from mdt_biz_utils import rdf, auto2shapely, mark_tags_v2
from mdt_biz_utils.geometry import coord_transformer
from data.market_tools import cal_group_market_data, house_clean, getYeardates
import hashlib


warnings.filterwarnings("ignore")
def generate_md5(input_string):
    md5 = hashlib.md5()
    md5.update(input_string.encode('utf-8'))
    return md5.hexdigest()

url = 'https://datlas.maicedata.com/api/auth/login/byname'
response = requests.post(url, json={
  'name': 'data_lvcheng',
  'password': generate_md5('aUwK5Y4z')})
 
# 通过os模块获取环境变量的值
headers = {
    'Authorization': response.json()['result']['auth'],
    'Mdt-user': response.json()['result']['mdt_user'],
    'Content-Type': 'application/json',
}

def jp_sumprice_angle(test_one, jp_set):
  # 总价重合度最高的10个竞品
  low_price = int(test_one['总价段'].values[0].split('-')[0]) * 10000
  high_price = int(test_one['总价段'].values[0].split('-')[1].split('w')[0]) * 10000
  jp_set_one = jp_set[(jp_set['成交套均总价']>=low_price) & (jp_set['成交套均总价']<=high_price)]
  jp_set_one = jp_set_one.groupby(['推广名', '板块']).agg({'成交套数':'sum'}).reset_index()
  jp_set_one['成交套数'] = jp_set_one['成交套数'].astype(int)
  jp_set_one = jp_set_one.sort_values('成交套数', ascending=False)
  jp_set_one = jp_set_one.reset_index(drop=True)
  jp_set_one_info = jp_set_one[['推广名', '板块', '成交套数']].head(10).to_dict()
  return jp_set_one, jp_set_one_info


def jp_dist_angle(test_one, jp_set):
  # 距离最相近的竞品
  jp_set_test = jp_set[['推广名', 'lng', 'lat', '板块']].drop_duplicates().reset_index(drop=True)
  jp_set_detail = nearest_kdtree(test_one, jp_set_test, limit=len(jp_set_test), keep_origin=True)
  jp_set_two = jp_set_test.iloc[jp_set_detail['ind_list'].values[0]]
  jp_set_two['距离'] = jp_set_detail['dist_list'].values[0]
  jp_set_two['距离'] = jp_set_two['距离'].round(0).astype(int)
  jp_set_two = jp_set_two.sort_values('距离')
  jp_set_two = jp_set_two.reset_index(drop=True)
  jp_set_two_info = jp_set_two[['推广名', '板块', '距离']].head(10).to_dict()
  return jp_set_two, jp_set_two_info


def jp_pop_od_angle(test_one, jp_set, od_df):
  # 人迹相似的竞品
  jp_set_test = jp_set[['推广名', 'lng', 'lat', '板块']].drop_duplicates().reset_index(drop=True)
  home_bk = test_one['板块'].values[0]
  od_df_one = od_df[od_df['居住板块'] == home_bk].sort_values('人数', ascending=False)
  gz_bk_text = list(od_df_one.head(5)['工作板块'])
  od_df_home = od_df[od_df['工作板块'].isin(gz_bk_text)]
  od_df_home = od_df_home.groupby(['居住板块'])[['人数']].sum()
  od_df_home = od_df_home.reset_index().rename(columns={'人数': '人迹相似人数', '居住板块': '板块'})
  jp_set_three = jp_set_test.merge(od_df_home, how='left', on='板块')
  jp_set_three['人迹相似人数'] = jp_set_three['人迹相似人数'].fillna(0)
  jp_set_three['人迹相似人数'] = jp_set_three['人迹相似人数'].round(0).astype(int)
  jp_set_three = jp_set_three.sort_values('人迹相似人数', ascending=False)
  jp_set_three = jp_set_three.reset_index(drop=True)
  jp_set_three_info = jp_set_three[['推广名', '板块', '人迹相似人数']].head(10).to_dict()
  return jp_set_three, jp_set_three_info, gz_bk_text


def jp_commute_angle(test_one, jp_set, od_df):
  # 通勤相似的竞品
  jp_set_test = jp_set[['推广名', 'lng', 'lat', '板块']].drop_duplicates().reset_index(drop=True)
  home_bk = test_one['板块'].values[0]
  od_df_one = od_df[od_df['居住板块'] == home_bk].sort_values('人数', ascending=False)
  od_df_work = od_df_one[['工作板块', '人数']].rename(columns={'人数': '通勤替代人数', '工作板块': '板块'})
  jp_set_four = jp_set_test.merge(od_df_work, how='left', on='板块')
  jp_set_four['通勤替代人数'] = jp_set_four['通勤替代人数'].fillna(0)
  jp_set_four['通勤替代人数'] = jp_set_four['通勤替代人数'].round(0).astype(int)
  jp_set_four = jp_set_four.sort_values('通勤替代人数', ascending=False)
  jp_set_four = jp_set_four.reset_index(drop=True)
  jp_set_four_info = jp_set_four[['推广名', '板块', '通勤替代人数']].head(10).to_dict()
  return jp_set_four, jp_set_four_info


def run(test_json):
  # 主函数
  od_df = rdf('./data/上海板块人迹OD_工作_居住_工作人口_KFS136_v4.csv')

  iso_df = rdf('./data/上海地铁_出站等时圈_步行12min.csv')
  iso_df = auto2shapely(iso_df)
  iso_df_all = iso_df.dissolve(by='buffer')
  iso_df_all['是否是地铁盘'] = '是'

  bk_df = rdf('./data/上海边界_地产板块_KFS136.csv')
  bk_df_label = rdf('./data/上海板块人口统计表.xlsx')
  bk_df = bk_df.merge(bk_df_label, on='板块', how='left')
  
  jp_set = rdf('./data/上海新房_竞品库_内部表.csv')
  test_df = pd.DataFrame([test_json])
  test_df = test_df.rename(columns={'plot_name': '地块名称', 'price_range': '总价段'})

  test_df = coord_transformer(test_df, srs_from='gcj02', srs_to='wgs84')
  test_df = mark_tags_v2(test_df, iso_df_all, ['是否是地铁盘'])
  test_df = mark_tags_v2(test_df, bk_df, ['板块', '是否是成熟开发板块'])
  test_df['是否是地铁盘'] = test_df['是否是地铁盘'].fillna('否')
  test_df[['地块名称', '板块', '总价段', '是否是地铁盘', '是否是成熟开发板块']]

  dk_info = {
    '地块名称': test_json['plot_name'],
    '总价段': test_json['price_range'],
  }

  test_one = test_df[test_df.index==0].reset_index(drop=True)
  geo_info = test_one[['是否是地铁盘', '是否是成熟开发板块', '板块']].to_dict()

  jp_set_one, jp_set_one_info = jp_sumprice_angle(test_one, jp_set)
  jp_set_two, jp_set_two_info = jp_dist_angle(test_one, jp_set)
  jp_set_three, jp_set_three_info, gz_bk_text = jp_pop_od_angle(test_one, jp_set, od_df)
  jp_set_four, jp_set_four_info = jp_commute_angle(test_one, jp_set, od_df)

  # 综合评分
  jp_set_test = jp_set[['推广名', 'lng', 'lat', '板块']].drop_duplicates().reset_index(drop=True)
  jp_set_result = jp_set_test.merge(jp_set_one[['推广名', '成交套数']], on='推广名', how='left')
  jp_set_result = jp_set_result.merge(jp_set_two[['推广名', '距离']], on='推广名', how='left')
  jp_set_result = jp_set_result.merge(jp_set_three[['推广名', '人迹相似人数']], on='推广名', how='left')
  jp_set_result = jp_set_result.merge(jp_set_four[['推广名', '通勤替代人数']], on='推广名', how='left')

  for j in ['成交套数', '人迹相似人数', '通勤替代人数']:
      jp_set_result[j] = jp_set_result[j].fillna(0)
      
  jp_set_result['总价重合视角_排名'] = jp_set_result['成交套数'].rank(ascending=False)
  jp_set_result['距离相近视角_排名'] = jp_set_result['距离'].rank(ascending=True)
  jp_set_result['人迹相似视角_排名'] = jp_set_result['人迹相似人数'].rank(ascending=False)
  jp_set_result['通勤替代视角_排名'] = jp_set_result['通勤替代人数'].rank(ascending=False)

  columns = ['总价重合视角_得分', '距离相近视角_得分']
  condition = (jp_set_result['总价重合视角_排名'] <= 10) | (jp_set_result['距离相近视角_排名'] <= 10)

  if test_one['是否是成熟开发板块'].values[0] == '是':
    columns.append('人迹相似视角_得分')
    condition = (jp_set_result['总价重合视角_排名'] <= 10) | (jp_set_result['人迹相似视角_排名'] <= 10) | (jp_set_result['距离相近视角_排名'] <= 10)
    
  if test_one['是否是地铁盘'].values[0] == '是' and test_one['是否是成熟开发板块'].values[0] == '否':
    columns.append('通勤替代视角_得分')
    condition = (jp_set_result['总价重合视角_排名'] <= 10) | (jp_set_result['通勤替代视角_排名'] <= 10) | (jp_set_result['距离相近视角_排名'] <= 10)
    
  text = [i.split('_')[0] for i in columns]
  scaler = MinMaxScaler(feature_range=(0, 10))
  jp_set_final = jp_set_result[condition]
  jp_set_final['总价重合视角_得分'] = scaler.fit_transform(jp_set_final[['成交套数']]).round(2)
  jp_set_final['距离相近视角_得分'] = 10 - scaler.fit_transform(jp_set_final[['距离']]).round(2)
  jp_set_final['人迹相似视角_得分'] = scaler.fit_transform(jp_set_final[['人迹相似人数']]).round(2)
  jp_set_final['通勤替代视角_得分'] = scaler.fit_transform(jp_set_final[['通勤替代人数']]).round(2)

  if '人迹相似视角_得分' in columns:
    jp_set_final['竞品综合得分'] = jp_set_final['总价重合视角_得分'] * 0.4 + jp_set_final['距离相近视角_得分'] * 0.4 + jp_set_final['人迹相似视角_得分'] * 0.2
  elif '通勤替代视角_得分' in columns:
    jp_set_final['竞品综合得分'] = jp_set_final['总价重合视角_得分'] * 0.4 + jp_set_final['距离相近视角_得分'] * 0.4 + jp_set_final['通勤替代视角_得分'] * 0.2
  else:
    jp_set_final['竞品综合得分'] = jp_set_final['总价重合视角_得分'] * 0.5 + jp_set_final['距离相近视角_得分'] * 0.5
  jp_set_final['竞品综合得分'] = scaler.fit_transform(jp_set_final[['竞品综合得分']]).round(2)

  jp_set_final = jp_set_final.sort_values(by='竞品综合得分', ascending=False)
  jp_set_final = jp_set_final.reset_index(drop=True)
  jp_set_final_info = jp_set_final[['推广名', '板块', '竞品综合得分'] + columns].head(10).to_dict()

  final_json = {
    'base_info': dk_info,
    'geo_info': geo_info,
    'need_consider': text,
    'price': jp_set_one_info,
    'distance': jp_set_two_info,
    'trajectory': jp_set_three_info,
    'commute': jp_set_four_info,
    'summary': jp_set_final_info,
  }
  print(final_json)
  return final_json

def run_newhouse(test_json):
    """
    新房筛选
    """
    bk_df = rdf('./data/上海边界_地产板块_KFS136.csv') 
    new_house_std = rdf('./data/上海新房_供应成交_标准版_FC017/')
    house_std = house_clean(new_house_std, bk_df, city='上海')
    config = {
        "now_month": '2025-04-01',
        "time_range": '近一年',
        "property_type": ['普通住宅', '别墅'],
        "supply_or_deal": ['成交', '供应'],
        "house_columns": ['成交套数', '供应套数'],
        "group_type": [],
        "house_type": '新房',
        "is_monthly": False,
        "is_yearly": False,
        "house_age": None,
    }
    data = cal_group_market_data(house_std, config)
    data = data[data['推广名'] == test_json['plot_name'].strip()]
    data_group = data.groupby(['成交月份']).agg({'成交套数': 'sum', '供应套数': 'sum'}).reset_index()
    
    months = getYeardates(end=config['now_month'], periods=12)
    df_months = pd.DataFrame({'成交月份': months})
    data_group = df_months.merge(data_group, on='成交月份', how='left')
    data_group = data_group.fillna(0)
    data_group_info = data_group.to_dict()
    print(data_group_info)
    return data_group_info


def isochrone_df(df: pd.DataFrame, 
                 cost: int, 
                 mode: str, 
                 headers: dict, 
                 sleep: int = 2) -> pd.DataFrame:
  """
  通过调用平台等时圈接口计算各类交通等时圈
  df: 输入经纬度数据框, 列名: lng, lat
  cost: 预计算等时圈时间, 单位分钟
  mode: 四种模式, walking(步行)|cycling(骑行)|driving(车行)|transport(轨交)
  headers: 请求头 example
  {
    'authorization': 'YOUR_AUTH_TOKEN',
    'mdt-user': 'YOUR_MDT_USER',
    'Content-Type': 'application/json',
  }
  sleep: 访问接口间隔时间, 单位秒, 禁止短时间大量调用接口, 可能导致平台超出负荷
  """
  print(headers)
  print('正在调用等时圈接口...')
  df = df.copy()
  lng = df['lng'].values.tolist()
  lat = df['lat'].values.tolist()
  result = []
  for i in tqdm(range(len(df))):
    lng_tmp = lng[i]
    lat_tmp = lat[i]
    base_url = "https://datlas.maicedata.com"
    url_tail = f"/api/webapi/mapbox/isochrone/v1/mapbox/{mode}/{lng_tmp},{lat_tmp}?"
    url = base_url + url_tail
    params = {'polygons': 'true', 'contours_minutes': cost}

    # 轨交等时圈需要polygons=true, 否则会积累错误缓存, 重新调用也会返回错误
    # 可以适当增加经纬度偏移差, 避免出现错误
    try:
        response = requests.get(url, headers=headers, params=params)
        response.raise_for_status() # 如果发生HTTP错误，会抛出异常
        response_json = response.json()
        if mode == 'transport':
            # 确保 'result' 键存在
            if 'result' not in response_json:
                # log error or handle missing key
                print(f"Warning: 'result' key not found in transport mode response for {lng_tmp},{lat_tmp}")
                result.append(None) # 或者其他错误标记
                continue
            response_json = response_json['result']
        result.append(response_json)
    except requests.exceptions.RequestException as e:
        print(f"API request failed for {lng_tmp},{lat_tmp}: {e}")
        result.append(None) # 或者其他错误标记
    except KeyError as e:
        print(f"KeyError in API response processing for {lng_tmp},{lat_tmp}: {e}")
        result.append(None) # 或者其他错误标记
    time.sleep(sleep)
  df['geometry'] = result
  df = auto2shapely(df)
  return df


def run_custom(input_json, bk_df, pop_df):
  """ 主函数
  input_json = {'plot_name': '象屿交控·中环云悦府', 'lng': 121.285118, 'lat': 31.188221}
  """
  print("输入地块信息:", input_json)
  # 1. 获取地块信息
  test_df = pd.DataFrame([input_json])
  test_df = coord_transformer(test_df, srs_from='gcj02', srs_to='wgs84')
  
  # 2. 获取板块数据统计表
  test_df = mark_tags_v2(test_df, bk_df, ['板块'])
  test_df = test_df.merge(bk_df, on='板块', how='left')
  bk_name = test_df['板块'].values[0]
  main_price = test_df['主力总价段'].values[0]
  if bk_name is np.nan:
    output_json = {
      'rc': {
        'code': 404,
        'msg': '板块不存在'
      },
      'plot_info' : {
        'plot_name': input_json['plot_name'], 
        'lng': input_json['lng'], 
        'lat': input_json['lat'], 
      }
    }
    return output_json

  # 3. 计算等时圈人口
  iso_df = rdf('./data/等时圈缓存.csv')
  iso_df = auto2shapely(iso_df)
  iso_config = [{'cost': 30, 'mode': 'transport'},
                {'cost': 20, 'mode': 'driving'}]
  iso_range = []
  for config in iso_config:
    iso_trans = iso_df[
      (iso_df['cost'] == config['cost']) & (iso_df['mode'] == config['mode']) & 
      (round(iso_df['lng'], 6) == round(test_df['lng'].values[0], 6)) & 
      (round(iso_df['lat'], 6) == round(test_df['lat'].values[0], 6))]
    # 如果缓存中没有, 则调用接口计算
    if iso_trans.empty:
      iso_trans = isochrone_df(test_df[['lng', 'lat', '板块']], config['cost'], config['mode'], headers, sleep=0)
      iso_trans['cost'] = config['cost']
      iso_trans['mode'] = config['mode']
      iso_trans[['lng', 'lat']] = iso_trans[['lng', 'lat']].round(6)
      iso_trans = iso_trans[iso_trans['geometry'].notnull()]
      
      iso_pop_df = mark_tags_v2(pop_df, iso_trans, ['mode', 'cost'])
      iso_pop_df = iso_pop_df[iso_pop_df['mode'].notnull()]
      iso_pop_df = iso_pop_df.groupby(['mode', 'cost'])[['居住人口', '工作人口']].sum().reset_index()
      
      iso_trans = iso_trans.merge(iso_pop_df, on=['mode', 'cost'], how='left')
      iso_trans = iso_trans[['lng', 'lat', '板块', 'geometry', 'cost', 'mode', '居住人口', '工作人口']]
      iso_trans.to_csv('./data/等时圈缓存.csv', 
                       index=False, mode='a', header=False, encoding='utf-8-sig')
    iso_range.append(iso_trans)
  iso_pop_df = pd.concat(iso_range)
  
  # 4. 计算人迹视角分板块的吸附客群厚度
  bk_attract_json = {
    '人迹视角': {}, 
    '看房视角': {}
  }
  for view in ['人迹视角', '看房视角']:
    if view == '看房视角':
      tag_bkname = '看房板块'
    else:
      tag_bkname = '居住板块'
    attract_industry = rdf(f'./data/上海吸附产业人口_{view}.csv', 
                          columns=[tag_bkname, '工作板块', f'{view}_吸附产业客群人数'])
    attract_industry = attract_industry[attract_industry['工作板块'] == bk_name]
    attract_industry = attract_industry.reset_index(drop=True)
    attract_industry = attract_industry.rename(columns={tag_bkname: '板块', f'{view}_吸附产业客群人数': '吸附人数'})
    attract_industry = attract_industry[['板块', '吸附人数']]
    bk_attract_json[view]['industry'] = attract_industry.to_dict()
    
    if view == '看房视角':
      tag_bkname = '看房板块'
    else:
      tag_bkname = '工作板块'
    attract_change = rdf(f'./data/上海吸附置换人口_{view}.csv', 
                        columns=['居住板块', tag_bkname, f'{view}_吸附置换客群人数'])
    attract_change = attract_change[attract_change['居住板块'] == bk_name]
    attract_change = attract_change.reset_index(drop=True)
    attract_change = attract_change.rename(columns={tag_bkname: '板块', f'{view}_吸附置换客群人数': '吸附人数'})
    attract_change = attract_change[['板块', '吸附人数']]
    bk_attract_json[view]['change'] = attract_change.to_dict()
  
  # 5.数据整理
  output_json = {
    'rc': {
        'code': 200,
        'msg': '成功'
    },
    'plot_info' : {
      'plot_name': input_json['plot_name'], 
      'lng': input_json['lng'], 
      'lat': input_json['lat'], 
    },
    'bk_info' :{
      'bk': bk_name,
      'onsale_house_name': test_df['推广名'].values[0], 
      'price_range': main_price, 
      'deal_num': int(test_df['成交套数'].values[0]), 
      'house_type': test_df['住宅类型'].values[0],
      'bk_pop_home': int(test_df['居住人口'].values[0]), 
      'bk_pop_work': int(test_df['工作人口'].values[0]), 
    },
    'iso_pop_info' : {
      'transport_30mins_pop_home': int(iso_pop_df[iso_pop_df['mode'] == 'transport']['居住人口'].values[0]), 
      'transport_30mins_pop_work': int(iso_pop_df[iso_pop_df['mode'] == 'transport']['工作人口'].values[0]), 
      'driving_20mins_pop_home': int(iso_pop_df[iso_pop_df['mode'] == 'driving']['居住人口'].values[0]), 
      'driving_20mins_pop_work': int(iso_pop_df[iso_pop_df['mode'] == 'driving']['工作人口'].values[0]), 
    },
    'customer_info': {
      'industry_view_od': {
        'local_pop': int(test_df['本地产业客群人数'].values[0]), 
        'attract_pop': int(test_df['人迹视角_吸附产业客群人数'].values[0]), 
        'total_pop': int(test_df['人迹视角_产业总客群人数'].values[0]), 
        'attract_pop_list': bk_attract_json['人迹视角']['industry'], 
      },
      'change_view_od': {
        'local_pop': int(test_df['本地置换客群人数'].values[0]), 
        'attract_pop': int(test_df['人迹视角_吸附置换客群人数'].values[0]), 
        'total_pop': int(test_df['人迹视角_置换总客群人数'].values[0]), 
        'attract_pop_list': bk_attract_json['人迹视角']['change'],
      },
      'industry_view_kf': {
        'local_pop': int(test_df['本地产业客群人数'].values[0]), 
        'attract_pop': int(test_df['看房视角_吸附产业客群人数'].values[0]), 
        'total_pop': int(test_df['看房视角_产业总客群人数'].values[0]), 
        'attract_pop_list': bk_attract_json['看房视角']['industry'], 
      },
      'change_view_kf': {
        'local_pop': int(test_df['本地置换客群人数'].values[0]), 
        'attract_pop': int(test_df['看房视角_吸附置换客群人数'].values[0]), 
        'total_pop': int(test_df['看房视角_置换总客群人数'].values[0]), 
        'attract_pop_list': bk_attract_json['看房视角']['change'],
      },
    }
  }
  print(output_json)
  return output_json


if __name__ == '__main__':
  pass
  # test_json = {
  #   'plot_name': '青浦区西虹桥徐泾中心QPPO-0102单元34-01地块',
  #   # '地块地址': '东至蟠秀路，南至34-02地块，西至蟠瑞路，北至蟠中东路',
  #   'lng': 121.285118,
  #   'lat': 31.188221,
  #   'price_range': '500-600w'
  # }
  # final_json = run(test_json)
  # print(final_json)
  # print('ok')
  
  # # 测试新房接口
  # test_json = {
  #   'plot_name': '浦开云璟'
  # }
  # final_json = run_newhouse(test_json)
  # print(final_json)
  # print('ok')
  
  # # 测试客群厚度接口
  # print(headers)
  # test_json = {'lng': 121.374827, 'lat': 31.113003}
  # print(run_custom(test_json))