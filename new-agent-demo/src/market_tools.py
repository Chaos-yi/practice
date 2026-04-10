import pandas as pd
from mdt_biz_utils.geometry import mark_tags_v2
import warnings

warnings.filterwarnings('ignore')


periods_mapping = {
    '近三个月': 3,
    '近六个月': 6,
    '近一年': 12,
    '近两年': 24,
}


def getYeardates(start=None, end=None, periods=None):
  # 获取时间序列
  Ydates = []
  temp = pd.date_range(start, end, periods, freq='MS')
  for date in temp:
    Ydates.append(str(date)[:10])
  return Ydates


def house_clean(df, bk_df, city):
  df['城市'] = city
  df = df[(df['lng'].notnull()) & (df['lat'].notnull())]
  df = df.rename(columns={"上市/成交日期": "日期",
                          "库存日期": "日期",
                          "成交日期": "日期"})
  # 日期打标
  df['日期'] = pd.to_datetime(df['日期'])
  df['成交月份'] = df['日期'].dt.strftime("%Y-%m-01")
  df['成交年份'] = df['日期'].dt.strftime("%Y-01-01")
  # 板块标签
  if ("板块" not in df.columns) and not bk_df.empty:
    df_address = df[['lng', 'lat']].drop_duplicates()
    df_address = mark_tags_v2(df_address, bk_df, ['板块'], drop_geometry=True)
    df = df.merge(df_address, on=['lng', 'lat'], how='left')
  return df


def cal_group_market_data(house_std, config):
  """example: 
  config = {
    "now_month" : '2023-12-01',    # 当前月份
    "time_range" : '近两年',        # 时间范围
    "property_type" : ['普通住宅'], # 筛选物业范围
    "house_age" : None,             # 房龄筛选
    "house_columns" : ['成交面积'], # 聚合求和字段
    "group_type" : ['板块'],        # 聚合类型：板块、城市
    "house_type" : '新房',          # 房源类型：新房、二手房、次新房
    "is_monthly" : False,           # 是否按月聚合
    "is_yearly" : False,            # 是否按年聚合
  }
  """
  periods = periods_mapping[config['time_range']]
  months = getYeardates(end=config['now_month'], periods=periods)
  house_std = house_std[house_std['成交月份'].isin(months)]
  if config['property_type']:
    house_std = house_std[house_std['物业类型'].isin(config['property_type'])]
  if config['house_age']:
    house_std = house_std[house_std['楼龄'] <= config['house_age']]
  if config['supply_or_deal']:
    house_std = house_std[house_std['供应or成交'].isin(config['supply_or_deal'])]
  if '成交套数' not in house_std.columns and '成交套数' in config['house_columns']:
    house_std.loc[house_std['供应or成交']=='成交', '成交套数'] = 1
  if config['is_monthly']:
    config['group_type'] += ['成交月份']
  if config['is_yearly']:
    config['group_type'] += ['成交年份']
  
  # 如果没有任何聚合字段, 则输出原始数据
  if len(config['group_type']) > 0: 
    house_group = house_std.groupby(
        config['group_type'], as_index=False)[config['house_columns']].sum()
  else:
    return house_std
  if '成交金额' in house_group.columns and '成交面积' in house_group.columns:
    house_group['成交均价'] = house_group['成交金额'] / house_group['成交面积']
  for i in config['house_columns'] + ['成交均价']:
    if config['is_monthly'] or config['is_yearly']:
      column_name = f"{config['house_type']}_{i}"
    else:
      column_name = f"{config['time_range']}_{config['house_type']}_{i}"
    house_group = house_group.rename(columns={i: column_name})
  return house_group


if __name__ == '__main__':
  new_house_std = pd.read_csv('./data/上海新房_供应成交_标准版_FC017.csv',
                              usecols=['推广名', '物业类型', '上市/成交日期', '供应套数',
                                       '供应面积', '成交套数', '成交面积', '成交金额', 'lng', 'lat'])
  bk_df = pd.read_csv('./data/上海板块评价.csv', usecols=['万科板块', 'geometry'])
  bk_df = bk_df.rename(columns={"万科板块": "板块"})

  new_house_std = house_clean(new_house_std, bk_df, city='上海')

  config = {
      "now_month": '2023-12-01',
      "time_range": '近两年',
      "property_type": ['普通住宅', '别墅'],
      "house_columns": ['成交面积', '成交金额', '供应面积', '供应套数', '成交套数'],
      "group_type": ['板块'],
      "house_type": '新房',
      "is_monthly": False,
      "is_yearly": False,
      "house_age": None,
  }
  data = cal_group_market_data(new_house_std, config)
  print(data)
