require('dotenv').config();
const express = require('express');
const multer = require('multer');
const fetch = require('node-fetch');
const path = require('path');

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, fieldSize: 50 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    if (/image\/(jpeg|png|webp)/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('只支持 JPG、PNG、WEBP 格式'));
    }
  }
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/analyze', upload.array('images', 20), async (req, res) => {
  if (!req.files || req.files.length < 5) {
    return res.status(400).json({ error: '请至少上传 5 张朋友圈截图' });
  }

  const imageMessages = req.files.map(file => ({
    type: 'image_url',
    image_url: {
      url: `data:${file.mimetype};base64,${file.buffer.toString('base64')}`
    }
  }));

  const systemPrompt = `你是一位情感分析专家和恋爱顾问。用户会提供一组朋友圈截图，请你仔细分析截图中的内容、文字、图片风格、互动行为，然后按照以下 JSON 格式输出分析结果，不要输出 JSON 以外的任何内容：

{
  "portrait": {
    "personality": [
      { "tag": "标签名", "desc": "具体描述" }
    ],
    "interests": ["兴趣1", "兴趣2"],
    "lifestyle": "生活方式描述",
    "emotion_status": "情感状态描述"
  },
  "style": {
    "frequency": "发圈频率描述",
    "content_types": ["类型1", "类型2"],
    "mood": "情绪倾向描述",
    "expression": "表达风格描述"
  },
  "strategy": {
    "topics": [
      { "topic": "话题", "example": "示例开场白" }
    ],
    "date_ideas": [
      { "scene": "约会场景", "reason": "推荐理由" }
    ],
    "avoid": ["雷区1", "雷区2"],
    "confession": "表白时机与方式建议"
  },
  "summary": "一段温暖鼓励的总结文字，100字以内"
}

注意：
- 基于截图内容推断，不要凭空捏造
- 若信息不足，在对应字段标注"信息不足，建议多观察"
- personality 至少给出 3 个标签，topics 给出 3 条，date_ideas 给出 2~3 个，avoid 给出 2~3 条`;

  try {
    const response = await fetch('https://ark.cn-beijing.volces.com/api/v3/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.ARK_API_KEY}`
      },
      body: JSON.stringify({
        model: 'doubao-seed-1-8-251228',
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: [
              ...imageMessages,
              { type: 'text', text: '请分析以上朋友圈截图，按照要求输出 JSON 分析报告。' }
            ]
          }
        ],
        max_tokens: 4096
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('API error:', errText);
      return res.status(502).json({ error: `AI 服务调用失败：${errText}` });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '';

    // 从内容中提取 JSON（模型可能在 JSON 前后加说明文字）
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.status(502).json({ error: 'AI 返回格式异常，请重试' });
    }

    const result = JSON.parse(jsonMatch[0]);
    res.json(result);
  } catch (err) {
    console.error('Server error:', err);
    res.status(500).json({ error: '服务器内部错误，请稍后重试' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`服务已启动：http://localhost:${PORT}`);
});
