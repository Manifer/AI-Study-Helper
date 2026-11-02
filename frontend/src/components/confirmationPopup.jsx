import '../styles/components/confirmationPopup.css';

function ConfirmationPopup({ title, onConfirm, onCancel, loading = false, confirmText = 'Yes', cancelText = 'No' }) {
    return (
        <div className="confirmationModalBackdrop" onClick={onCancel}>
            <div
                className="confirmationCard"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
            >
                <p className="confirmationTitle">{title}</p>
                <div className="confirmationActions">
                    <button
                        className="confirmationButtonNo"
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                    >
                        {cancelText}
                    </button>
                    <button
                        className="confirmationButtonYes"
                        type="button"
                        disabled={loading}
                        onClick={onConfirm}
                    >
                        {loading ? '...' : confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default ConfirmationPopup;
