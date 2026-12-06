interface Props {
  onSample: () => void
}

export default function Header({ onSample }: Props) {
  return (
    <header className="hero">
      <div className="hero__bar">
        <a className="brand" href="#top" aria-label="回到顶部">
          <span className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="22" height="22">
              <path
                d="M5 23l6-14 5 9 3-5 8 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="brand__text">
            Critical &amp; Flexible Thinking
            <em>Activity Designer</em>
          </span>
        </a>
        <div className="hero__badges">
          <span className="badge badge--local">本地模板模式 · 无需 API Key</span>
          <span className="badge">浏览器内解析 · 不上传文件</span>
        </div>
      </div>

      <div className="hero__body" id="top">
        <p className="eyebrow">FOR ENGLISH TEACHERS · 二语教学 · 教研</p>
        <h1>
          把课本章节变成
          <br />
          一堂<span className="mark">思维训练课</span>
        </h1>
        <p className="hero__lede">
          上传课本的某一章 PDF / Word，设定学生水平与课堂时长，得到 3–5
          个与课文强相关、可直接进课堂的活动方案。每个活动都同时训练<strong>证据判断</strong>与
          <strong>思维灵活性</strong>——不是套话模板，而是围绕你这一章的人物、数字与观点设计。
        </p>
        <div className="hero__actions">
          <button className="btn btn--primary" onClick={onSample}>
            用示例章节试一次
          </button>
          <a className="btn btn--ghost" href="#workbench">
            上传我的章节
          </a>
        </div>
        <ul className="hero__steps">
          <li>
            <span>01</span> 上传 PDF / DOCX，自动提取文本
          </li>
          <li>
            <span>02</span> 设定水平、时长、技能偏好
          </li>
          <li>
            <span>03</span> 生成活动，复制或导出 Markdown
          </li>
        </ul>
      </div>
    </header>
  )
}
