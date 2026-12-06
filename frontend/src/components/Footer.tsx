import React from 'react';
import { landingContent } from '../content/landingContent';
import zaloIcon from '../assets/Icon_Zalo.webp';

const linkClass = 'text-inherit no-underline transition-colors hover:text-brand';
const headingClass = 'mb-4 font-display text-base font-bold leading-snug tracking-[-0.01em]';
const listClass = 'm-0 flex list-none flex-col gap-2.5 p-0 text-[#3d4a47] dark:text-[#bdc6c4]';

const Footer: React.FC = () => {
    return (
        <footer
            id="lien-he"
            className="scroll-mt-20 bg-[#e9eeec] px-[clamp(22px,5vw,64px)] pb-10 pt-[clamp(56px,8vw,88px)] font-body text-base leading-relaxed text-[#111a18] dark:bg-[#0a0f0e] dark:text-[#eef3f0]"
        >
            <div className="mx-auto max-w-[1160px]">
                <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.6fr]">
                    <div>
                        <a href="/" className="mb-3.5 inline-block font-display text-[26px] font-medium leading-tight tracking-[-0.03em] text-inherit no-underline">
                            <b className="font-bold text-brand">Đức Huy</b> Education
                        </a>
                        <p className="m-0 max-w-[38ch] text-[#3d4a47] dark:text-[#bdc6c4]">
                            Hệ thống giáo dục trực tuyến chất lượng cao, mang kiến thức thực chiến đến mọi người.
                        </p>
                    </div>
                    <div>
                        <h4 className={headingClass}>Khóa học</h4>
                        <ul className={listClass}>
                            <li><a className={linkClass} href="/danh-muc-khoa-hoc">Frontend ReactJS</a></li>
                            <li><a className={linkClass} href="/danh-muc-khoa-hoc">Backend NodeJS</a></li>
                            <li><a className={linkClass} href="/danh-muc-khoa-hoc">UI/UX Design</a></li>
                        </ul>
                    </div>
                    <div>
                        <h4 className={headingClass}>Về chúng tôi</h4>
                        <ul className={listClass}>
                            <li><a className={linkClass} href="/#learning-paths">Lộ trình học</a></li>
                            <li><a className={linkClass} href="/#teachers">Giảng viên</a></li>
                            <li><a className={linkClass} href="/lien-he">Liên hệ</a></li>
                        </ul>
                    </div>
                    <div>
                        <h4 className={headingClass}>Liên hệ</h4>
                        <ul className={listClass}>
                            <li><a className={linkClass} href={`tel:${landingContent.contact.phone}`}>Hotline: {landingContent.contact.phone}</a></li>
                            <li><a className={`${linkClass} break-words`} href={`mailto:${landingContent.contact.email}`}>{landingContent.contact.email}</a></li>
                            <li>Địa chỉ: Trần Cung, Phường Nghĩa Đô, Thành Phố Hà Nội</li>
                            <li>
                                <a href="/lien-he" className={`${linkClass} inline-flex items-center gap-2`}>
                                    <img src={zaloIcon} alt="Zalo" className="size-[22px] object-contain" /> Kênh tư vấn
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </footer>
    );
};

export default Footer;
