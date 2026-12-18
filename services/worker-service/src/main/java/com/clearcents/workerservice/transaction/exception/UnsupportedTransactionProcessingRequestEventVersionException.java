package com.clearcents.workerservice.transaction.exception;

import com.clearcents.eventcontracts.TransactionProcessingRequestEvent;

public class UnsupportedTransactionProcessingRequestEventVersionException extends RuntimeException {

    public UnsupportedTransactionProcessingRequestEventVersionException(int receivedVersion) {
        super(
                "Unsupported transaction-processing request event version: "
                        + receivedVersion
                        + ". Supported version: "
                        + TransactionProcessingRequestEvent.CURRENT_VERSION
        );
    }
}