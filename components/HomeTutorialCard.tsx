// The WTSL online guide on YouTube, shown on the landing page so new players find it.
const VIDEO_ID = 'NlkqYTuO7Yc';

export default function HomeTutorialCard() {
  const url = `https://youtu.be/${VIDEO_ID}`;
  return (
    <div className="sidebar-card tutorial-card">
      <h3 className="display">New to WTSL?</h3>
      <p>Watch the online guide: setting up the mod, hosting and joining matches, and posting your results.</p>
      <a className="tutorial-thumb" href={url} target="_blank" rel="noreferrer" aria-label="Watch the WTSL online guide on YouTube">
        <img src={`https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`} alt="WTSL online guide video thumbnail" loading="lazy" width={480} height={360} />
        <span className="tutorial-play" aria-hidden="true" />
      </a>
      <a className="btn btn-sm" style={{ width: '100%', marginTop: 14 }} href={url} target="_blank" rel="noreferrer">Watch on YouTube ↗</a>
    </div>
  );
}
