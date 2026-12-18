package com.clearcents.apiservice.user.exception;

public class ClearCentsUserNotFoundException extends RuntimeException {

    public ClearCentsUserNotFoundException(Long id) {
        super("User not found with id: " + id);
    }

    public ClearCentsUserNotFoundException(String username) {
        super("User not found with username: " + username);
    }
}