export default function ProfileAvatar({ src }) {
    return (
        <span className="profile-avatar" aria-hidden="true">
            {src && <img src={src} alt="" />}
        </span>
    );
}
