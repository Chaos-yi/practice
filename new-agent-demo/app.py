from flask import Flask, request, jsonify
from flask_cors import CORS  # 导入 Flask-CORS
from src.run import run, run_newhouse, run_custom
from mdt_biz_utils import rdf, auto2shapely
import os
from dotenv import load_dotenv  # 导入 dotenv 库

# 加载 .env 文件中的环境变量
load_dotenv()

app = Flask(__name__)
CORS(app)  # 启用 CORS 支持，允许所有来源访问

# 提前读取数据, 加快接口速度
bk_df = rdf('./data/上海板块_数据统计表.csv')
pop_df = rdf('./data/上海人口_日夜人口_Polygon_v4.csv', 
            columns=['居住人口', '工作人口', 'geometry'])
pop_df = auto2shapely(pop_df)
bk_df = auto2shapely(bk_df)

@app.route('/process', methods=['POST'])
def process_dict():
    """
    接收一个 JSON 
    例如: {
    'polt_name': '青浦区西虹桥徐泾中心QPPO-0102单元34-01地块',
    'lng': 121.285118,
    'lat': 31.188221,
    'price_range': '500-600w'
    }
    """
    if not request.is_json:
        return jsonify({"error": "请求必须是 JSON 格式"}), 400

    input_dict = request.get_json()
    output_dict = run(input_dict)
    return jsonify(output_dict)
  
  
@app.route('/newhouse', methods=['POST'])
def process_dict2():
    """
    接收一个 JSON 
    例如: {'polt_name': '浦开云璟'}
    """
    if not request.is_json:
        return jsonify({"error": "请求必须是 JSON 格式"}), 400

    input_dict = request.get_json()
    output_dict = run_newhouse(input_dict)
    return jsonify(output_dict)


@app.route('/custom', methods=['POST'])
def process_dict3():
    """
    接收一个 JSON 
    例如: {'polt_name': '浦开云璟',
          'lng': 121.285118,
          'lat': 31.188221,}
    """
    if not request.is_json:
        return jsonify({"error": "请求必须是 JSON 格式"}), 400
    input_dict = request.get_json()
    output_dict = run_custom(input_dict, bk_df, pop_df)
    return jsonify(output_dict)

if __name__ == '__main__':
    # 使用 development server 运行，请勿在生产环境中使用
    # 可以通过设置 host='0.0.0.0' 使其在网络上可用
    host = os.getenv('FLASK_HOST', '192.168.30.44')
    port = int(os.getenv('FLASK_PORT', '5000'))
    app.run(host=host, port=port)