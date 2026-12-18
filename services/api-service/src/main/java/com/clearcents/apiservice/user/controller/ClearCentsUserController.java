package com.clearcents.apiservice.user.controller;

import com.clearcents.apiservice.auth.dto.ClearCentsUserProfileUpdateRequest;
import com.clearcents.apiservice.user.dto.ClearCentsUserResponse;
import com.clearcents.apiservice.user.dto.ClearCentsUserUpdateRequest;
import com.clearcents.apiservice.user.service.ClearCentsUserService;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

import static com.clearcents.apiservice.common.config.OpenApiConfig.BEARER_AUTH;

@RestController
@RequestMapping("/api/v1/users")
@Tag(
        name = "Users",
        description = "Authenticated profile and administrative user operations"
)
@SecurityRequirement(name = BEARER_AUTH)
public class ClearCentsUserController {

    private final ClearCentsUserService service;

    public ClearCentsUserController(ClearCentsUserService service) {
        this.service = service;
    }


    @GetMapping
    public ResponseEntity<List<ClearCentsUserResponse>> getUsers() {

        return ResponseEntity.ok(
                service.getAllUsers()
        );
    }


    @GetMapping("/{id}")
    public ResponseEntity<ClearCentsUserResponse> getUserById(@PathVariable Long id) {

        return ResponseEntity.ok(
                service.getUserById(id)
        );
    }

    @GetMapping("/me")
    public ResponseEntity<ClearCentsUserResponse> getCurrentUser(Authentication authentication) {
        ClearCentsUserResponse response =
                service.getUserByUsername(authentication.getName());

        return ResponseEntity.ok(response);
    }

    @PutMapping("/{id}")
    public ResponseEntity<ClearCentsUserResponse> updateUser(@PathVariable Long id,
            @Valid @RequestBody ClearCentsUserUpdateRequest request
    ) {

        return ResponseEntity.ok(
                service.updateUser(id, request)
        );
    }

    @PutMapping("/me")
    public ResponseEntity<ClearCentsUserResponse> updateCurrentUser(
            Authentication authentication,
            @Valid @RequestBody
            ClearCentsUserProfileUpdateRequest request
    ) {
        ClearCentsUserResponse response =
                service.updateCurrentUser(
                        authentication.getName(),
                        request
                );

        return ResponseEntity.ok(response);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteUser(@PathVariable Long id) {

        service.deleteUser(id);

        return ResponseEntity.noContent().build();
    }
}