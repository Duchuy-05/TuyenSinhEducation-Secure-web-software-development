import React, { useState } from 'react';
import { myCourseApi } from '../../services/my-course.api';
import type { LearnerBlock } from '../../services/my-course.api';
import { getYouTubeEmbedUrl } from '../../utils/video.util';

const Missing: React.FC<{ children: string }> = ({ children }) => (
    <p className="text-sm text-gray-500 bg-gray-50 rounded-lg p-4">{children}</p>
);

const VideoBlock: React.FC<{ url: string }> = ({ url }) => {
    if (!url) return <Missing>Video này chưa sẵn sàng.</Missing>;
    const embedUrl = getYouTubeEmbedUrl(url);
    return (
        <div className="aspect-video w-full rounded-xl overflow-hidden bg-black">
            {embedUrl ? (
                <iframe
                    src={embedUrl}
                    title="Video bài học"
                    className="w-full h-full"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allow="fullscreen; encrypted-media; picture-in-picture"
                    allowFullScreen
                />
            ) : (
                <video src={url} controls className="w-full h-full object-contain" />
            )}
        </div>
    );
};

interface QuizProps {
    courseId: string;
    blockId: string;
    question: string;
    options: string[];
}

const QuizBlock: React.FC<QuizProps> = ({ courseId, blockId, question, options }) => {
    const [answer, setAnswer] = useState<number | null>(null);
    const [isCorrect, setIsCorrect] = useState<boolean | null>(null);
    const [isChecking, setIsChecking] = useState(false);
    const [hasError, setHasError] = useState(false);

    const choose = (index: number) => {
        setAnswer(index);
        setIsCorrect(null);
        setHasError(false);
    };

    const check = async () => {
        if (answer === null) return;
        setIsChecking(true);
        setHasError(false);
        try {
            setIsCorrect(await myCourseApi.checkQuiz(courseId, blockId, answer));
        } catch (error) {
            console.error('Lỗi chấm câu trả lời:', error);
            setHasError(true);
        } finally {
            setIsChecking(false);
        }
    };

    return (
        <fieldset className="border border-[#E5E7EB] rounded-xl p-5" disabled={isChecking}>
            <legend className="px-2 text-xs font-bold text-[#E5664B] uppercase">Câu hỏi trắc nghiệm</legend>
            <p className="font-semibold text-[#1F2937] mb-4 whitespace-pre-wrap break-words">{question}</p>
            <div className="space-y-2">
                {options.map((option, index) => (
                    <label
                        key={index}
                        className={`flex items-center gap-3 p-3 border rounded-lg text-sm cursor-pointer transition-colors ${answer === index ? 'border-[#E5664B] bg-orange-50' : 'border-[#E5E7EB] hover:bg-gray-50'}`}
                    >
                        <input
                            type="radio"
                            name={`quiz-${blockId}`}
                            checked={answer === index}
                            onChange={() => choose(index)}
                            className="accent-[#E5664B]"
                        />
                        <span className="break-words min-w-0">{option}</span>
                    </label>
                ))}
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-4">
                <button
                    type="button"
                    onClick={check}
                    disabled={answer === null}
                    className="bg-[#E5664B] hover:bg-[#d6553a] text-white font-medium py-2 px-5 rounded-lg text-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {isChecking ? 'Đang chấm...' : 'Kiểm tra'}
                </button>
                <p role="status" className="text-sm font-semibold">
                    {isCorrect === true && <span className="text-emerald-600">✓ Chính xác!</span>}
                    {isCorrect === false && <span className="text-red-600">✗ Chưa đúng, bạn thử lại nhé.</span>}
                    {hasError && <span className="text-red-600">Chưa chấm được, vui lòng thử lại.</span>}
                </p>
            </div>
        </fieldset>
    );
};

const LessonBlock: React.FC<{ courseId: string; block: LearnerBlock }> = ({ courseId, block }) => {
    switch (block.type) {
        // Văn bản hiển thị dạng thường: React tự escape nên không chạy được HTML do người soạn nhập.
        case 'text': return <p className="text-gray-700 leading-relaxed whitespace-pre-wrap break-words">{block.data.content}</p>;
        case 'video': return <VideoBlock url={block.data.url} />;
        case 'image': return block.data.url
            ? <img src={block.data.url} alt="Hình minh họa bài học" className="max-w-full mx-auto rounded-xl border border-[#E5E7EB]" />
            : <Missing>Hình ảnh này chưa sẵn sàng.</Missing>;
        case 'quiz': return <QuizBlock courseId={courseId} blockId={block.id} {...block.data} />;
        default: return null;
    }
};

export default LessonBlock;
